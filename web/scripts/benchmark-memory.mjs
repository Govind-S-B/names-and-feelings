import { chromium } from "playwright";
import assert from "node:assert/strict";
const urls = process.argv.slice(2),
  trials = Number(process.env.TRIALS || 10);
assert.equal(urls.length, 2, "Supply two production preview URLs");
assert.ok(Number.isSafeInteger(trials) && trials > 0);
const budget = Number(process.env.MAX_REGRESSION ?? Infinity);
assert.ok(budget > 0, "MAX_REGRESSION must be a positive percentage");
const browser = await chromium.launch({ channel: "chrome" });
const client = await browser.newBrowserCDPSession();
// Playwright directly exposes page sessions. Attach to the dedicated workers
// separately so the report includes the analysis and generator heaps too.
let seq = 0;
async function attach(targetId) {
  const { sessionId } = await client.send("Target.attachToTarget", {
    targetId,
    flatten: false,
  });
  return {
    send: async (method, params = {}) => {
      const id = ++seq;
      let next;
      const v = new Promise((resolve, reject) => {
        const timeout = setTimeout(() => {
          client.off("Target.receivedMessageFromTarget", next);
          reject(Error("Timeout " + method));
        }, 6000);
        next = (e) => {
          if (e.sessionId === sessionId) {
            const m = JSON.parse(e.message);
            if (m.id !== id) return;
            clearTimeout(timeout);
            client.off("Target.receivedMessageFromTarget", next);
            if (m.error) reject(Error(JSON.stringify(m.error)));
            else resolve(m.result);
          }
        };
        client.on("Target.receivedMessageFromTarget", next);
      });
      await client.send("Target.sendMessageToTarget", {
        sessionId,
        message: JSON.stringify({ id, method, params }),
      });
      return v;
    },
    detach: () => client.send("Target.detachFromTarget", { sessionId }),
  };
}
// Runtime.getHeapUsage reports used JS, the embedder heap, and backing stores.
// Keep WebAssembly linear high-water in benchmark-wasm, independent of CDP.
// Only one page is open while taking these measurements.
async function memory(page) {
  const main = await page.context().newCDPSession(page);
  const eligible = await client.send("Target.getTargets");
  const targets = eligible.targetInfos.filter(
    (t) => t.type === "worker" && t.url.startsWith(page.url()),
  );
  const tabs = { main };
  try {
    for (const t of targets)
      tabs[t.url.includes("analysis.worker") ? "analysis" : "lookup"] =
        await attach(t.targetId);
    assert.ok(tabs.lookup, "lookup missing");
    const parts = {};
    let total = 0,
      heap = 0,
      native = 0,
      buffers = 0;
    for (const [name, tab] of Object.entries(tabs)) {
      await tab.send("HeapProfiler.collectGarbage");
      const { usedSize, embedderHeapUsedSize, backingStorageSize } =
        await tab.send("Runtime.getHeapUsage");
      parts[name] = [usedSize, embedderHeapUsedSize, backingStorageSize];
      heap += usedSize;
      native += embedderHeapUsedSize;
      buffers += backingStorageSize;
      total += usedSize + embedderHeapUsedSize + backingStorageSize;
    }
    const { nodes, jsEventListeners } = await main.send(
      "Memory.getDOMCounters",
    );
    return { total, heap, native, buffers, nodes, jsEventListeners, parts };
  } finally {
    for (const t of Object.values(tabs)) await t.detach();
  }
}
async function run(j, i) {
  const page = await browser.newPage({
    serviceWorkers: "block",
    viewport: { width: 1440, height: 900 },
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const idle = async (n) => {
    await page.waitForFunction(
      (n) =>
        window.bne &&
        !bne.status().busy &&
        document.querySelectorAll("#results .pin").length === n,
      n,
    );
    await page.evaluate(async () => {
      await bne.flush();
      await document.fonts.ready;
      await new Promise((r) =>
        requestAnimationFrame(() => requestAnimationFrame(r)),
      );
    });
  };
  await page.addInitScript(
    (seed) => {
      const old = crypto.getRandomValues.bind(crypto);
      crypto.getRandomValues = (x) =>
        x instanceof Uint32Array ? x.fill(seed) : old(x);
    },
    [42, 7, 91, 2025, 123456, 55, 3, 5, 33, 112][i % 10],
  );
  try {
    await page.goto(urls[j]);
    await idle(24);
    const result = { fresh: await memory(page) };
    for (const word of ["Figma", "Claude"]) {
      await page.evaluate(async (word) => await bne.quickSearch(word), word);
      await idle(24);
      assert.equal(
        await page.evaluate(() => bne.history()[0].referenceInput),
        word,
      );
      result[word] = await memory(page);
      assert.ok(result[word].parts.analysis);
    }
    await page.evaluate(() =>
      bne.explore({
        settings: { mood: "calm", seed: 1729, length: 8 },
        count: 24,
        checked: false,
      }),
    );
    await idle(24);
    for (let n = 2; n <= 20; n++) {
      await page.evaluate(() => bne.next());
      await page.waitForFunction(
        (n) =>
          !bne.status().busy &&
          document.querySelectorAll("#results .pin").length === 24 * n,
        n,
      );
    }
    await idle(480);
    result.board = await memory(page);
    assert.deepEqual(errors, []);
    const rows = await page
      .locator("#results .pin")
      .evaluateAll((els) => els.map((x) => x.dataset.name));
    return { result, rows };
  } finally {
    await page.close();
  }
}
function median(list) {
  list.sort((a, b) => a - b);
  return (
    (list[Math.floor((list.length - 1) / 2)] +
      list[Math.floor(list.length / 2)]) /
    2
  );
}
const pairs = [];
try {
  for (let i = 0; i < trials; i++) {
    const v = [];
    for (const j of [i % 2, 1 - (i % 2)]) v[j] = await run(j, i);
    assert.deepEqual(v[0].rows, v[1].rows);
    pairs.push(v.map((t) => t.result));
  }
  const medians = {};
  for (const key of Object.keys(pairs[0][0])) {
    const [before, release] = [0, 1].map((index) =>
      median(pairs.map((p) => p[index][key].total)),
    );
    medians[key] = {
      before,
      release,
      changePercent: (release / before - 1) * 100,
    };
    if (release * 100 >= before * (100 + budget)) process.exitCode = 1;
  }
  console.log(
    JSON.stringify(
      {
        chrome: browser.version(),
        trials,
        medians,
        pairs: process.env.RAW ? pairs : undefined,
      },
      null,
      2,
    ),
  );
} finally {
  await browser.close();
}
