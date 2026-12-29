// Two static production builds served from the same kind of origin.
// Use separate, ephemeral contexts so real profiles are never involved.
import assert from "node:assert/strict";
import { chromium } from "playwright";

const endpoints = process.argv.slice(2);
assert.equal(endpoints.length, 2, "Supply the baseline and candidate URLs");
const trials = Number(process.env.TRIALS ?? 40);
const cpu = Number(process.env.CPU ?? 1);
const phase = process.env.PHASE ?? "all";
const viewport = process.env.VIEWPORT ?? "both";
assert.ok(["both", "desktop", "mobile"].includes(viewport));
assert.ok(["all", "startup", "actions", "parity"].includes(phase));
assert.ok(Number.isSafeInteger(trials) && trials > 0 && cpu >= 1);
const browser = await chromium.launch({ channel: "chrome" });
const budget = Number(process.env.MAX_REGRESSION ?? Infinity);
assert.ok(budget > 0, "MAX_REGRESSION must be a positive percentage");
const samples = {};
const errors = [];
const seeds = [
  42, 7, 91, 2025, 123456, 8, 33, 201, 3, 6, 102, 73, 100, 938, 55, 1, 5, 9, 66,
  117, 121, 90, 27, 88,
];
const median = (xs) => {
  const a = xs.slice().sort((x, y) => x - y),
    mid = Math.floor(a.length / 2);
  return (a[mid] + a[Math.floor((a.length - 1) / 2)]) / 2;
};
function record(name, pair) {
  assert.ok(pair.every(Number.isFinite), name);
  (samples[name] ??= []).push(pair);
}
async function paired(i, run) {
  const results = [];
  for (const j of [i % 2, 1 - (i % 2)]) results[j] = await run(j);
  assert.deepEqual(errors, []);
  return results;
}
async function network(page) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Network.enable");
  await cdp.send("Network.emulateNetworkConditions", {
    offline: false,
    latency: 50,
    downloadThroughput: 1250000,
    uploadThroughput: 1250000,
  });
}
async function open(j, i = 0, startup = false) {
  const mobile =
    startup && (viewport === "mobile" || (viewport === "both" && i % 4 < 2));
  // Every 96 mixed pairs, each of the 24 seeds appears in both
  // viewports, once per execution order. Avoid tying a particular
  // board or set of fonts to the build that always goes first.
  const seedIndex =
    startup && viewport === "both"
      ? Math.floor(i / 4) + (i % 4) * (seeds.length / 4)
      : i;
  const page = await browser.newPage({
    serviceWorkers: startup ? "allow" : "block",
    isMobile: mobile,
    hasTouch: mobile,
    viewport: mobile
      ? { width: 390, height: 844 }
      : { width: 1350, height: 920 },
  });
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(
    ({ seed, startup }) => {
      const original = crypto.getRandomValues.bind(crypto);
      crypto.getRandomValues = (x) =>
        x instanceof Uint32Array ? x.fill(seed) : original(x);
      let m = seed;
      Math.random = () => (m = (m * 48271) % 2147483647) / 2147483647;
      window.cards = () =>
        [...document.querySelectorAll("#results .pin")].map((e) => [
          e.dataset.name,
          e.dataset.identity,
        ]);
      window.drawn = () =>
        new Promise((r) =>
          requestAnimationFrame(() => requestAnimationFrame(r)),
        );
      if (!startup) return;
      window.timings = { cls: 0 };
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) timings.lcp = entry.startTime;
      }).observe({ type: "largest-contentful-paint", buffered: true });
      new PerformanceObserver((list) => {
        for (const e of list.getEntries())
          if (!e.hadRecentInput) timings.cls += e.value;
      }).observe({ type: "layout-shift", buffered: true });
      const obs = new MutationObserver(() => {
        if (!document.querySelector("#results .pin")) return;
        obs.disconnect();
        timings.board = performance.now();
        drawn().then(async () => {
          timings.frame = performance.now();
          await document.fonts.ready;
          timings.fonts = performance.now();
          await drawn();
          window.measured = true;
        });
      });
      obs.observe(document, { subtree: true, childList: true });
    },
    { seed: seeds[seedIndex % seeds.length], startup },
  );
  if (cpu > 1) {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: cpu });
  }
  if (startup) await network(page);
  await page.goto(endpoints[j], { waitUntil: "domcontentloaded" });
  if (!startup)
    await page.waitForFunction(() => window.bne && !bne.status().busy);
  return page;
}
async function startupRun(j, i) {
  const p = await open(j, i, true),
    runs = {};
  for (const action of ["cold", "repeat", "offline"]) {
    if (action !== "cold") {
      // Let installation finish and the tab settle before the next navigation.
      await p.evaluate(async () => {
        const sw = (await navigator.serviceWorker.ready).active;
        if (sw.state !== "activated")
          await new Promise((r) =>
            sw.addEventListener("statechange", r, { once: true }),
          );
        await new Promise((r) => requestIdleCallback(() => r()));
      });
      await p.waitForTimeout(200 + ((i * 7) % 43));
      if (action === "offline") await p.context().setOffline(true);
      await p.reload({ waitUntil: "domcontentloaded" });
    }
    await p.waitForFunction(
      () =>
        window.bne &&
        !bne.status().busy &&
        window.measured &&
        window.timings.lcp,
    );
    runs[action] = await p.evaluate(async () => {
      await bne.flush();
      const fcp = performance.getEntriesByName("first-contentful-paint")[0]
        .startTime;
      return { measurements: { ...timings, fcp }, cards: cards() };
    });
    assert.equal(runs[action].cards.length, 24);
  }
  await p.close();
  return runs;
}
async function startup() {
  for (let i = 0; i < trials; i++) {
    const runs = await paired(i, (j) => startupRun(j, i));
    if (process.env.PROGRESS && (i + 1) % 24 === 0)
      console.error(`Completed ${i + 1}/${trials} startup pairs at ${cpu}× CPU`);
    for (const action of Object.keys(runs[0])) {
      assert.deepEqual(runs[1][action].cards, runs[0][action].cards);
      for (const metric of Object.keys(runs[0][action].measurements))
        record(
          action + "." + metric,
          runs.map((x) => x[action].measurements[metric]),
        );
    }
  }
}
async function search(p, word) {
  return p.evaluate(async (w) => {
    await bne.flush();
    const t = performance.now();
    if (!(await bne.quickSearch(w)))
      throw Error(document.querySelector("#board-search-status").textContent);
    await new Promise((resolve) =>
      requestAnimationFrame(function tick() {
        if (!bne.status().busy) requestAnimationFrame(resolve);
        else requestAnimationFrame(tick);
      }),
    );
    return {
      ms: performance.now() - t,
      cards: cards(),
      reference: bne.history()[0].reference,
      dictionary: performance
        .getEntriesByType("resource")
        .filter((e) => e.name.includes("cmudict")).length,
    };
  }, word);
}
function compareSearch(label, r) {
  assert.deepEqual(r[0].cards, r[1].cards);
  assert.equal(r[0].reference, r[1].reference);
  assert.equal(r[0].cards.length, 24);
  record(
    label,
    r.map((x) => x.ms),
  );
}
async function firstSearch() {
  const words = ["Figma", "Quartz", "Zephyr", "Stripe", "Lumora"];
  for (let i = 0; i < words.length * 3; i++) {
    const word = words[i % words.length];
    const r = await paired(i, async (j) => {
      const p = await open(j, i);
      await p.evaluate(() => document.fonts.ready);
      await network(p);
      const res = await search(p, word);
      await p.close();
      return res;
    });
    const exact = word.toLowerCase() === r[0].reference.toLowerCase();
    if (exact) assert.equal(r[1].dictionary, 0);
    compareSearch(exact ? "first.exact" : "first.corrected", r);
  }
}
async function paging(pages) {
  for (const p of pages) {
    await p.evaluate(() =>
      bne.explore({
        settings: { mood: "calm", seed: 1729, length: 8 },
        count: 24,
        checked: false,
      }),
    );
    await p.waitForFunction(() => !bne.status().busy);
    await p.evaluate(async () => {
      window.first = document.querySelector("#results .pin");
      await bne.save(first.dataset.name);
      await bne.flush();
    });
  }
  for (let n = 2; n <= 20; n++) {
    const r = await paired(n, (j) =>
      pages[j].evaluate(async () => {
        await bne.flush();
        const board = document.querySelector("#results"),
          t = performance.now();
        const done = new Promise((resolve) => {
          const obs = new MutationObserver(() => {
            if (bne.status().busy) return;
            obs.disconnect();
            resolve(performance.now() - t);
          });
          obs.observe(board, { childList: true });
        });
        bne.next();
        const update = await done;
        await drawn();
        return {
          update,
          frame: performance.now() - t,
          cards: cards(),
          preserved: window.first === board.firstElementChild,
          saved: board
            .querySelector("[data-save-identity]")
            .getAttribute("aria-pressed"),
        };
      }),
    );
    assert.deepEqual(r[0].cards, r[1].cards);
    assert.equal(r[1].cards.length, 24 * n);
    assert.ok(r[1].preserved && r[1].saved === "true");
    for (const metric of ["update", "frame"])
      record(
        "paging." + metric,
        r.map((x) => x[metric]),
      );
  }
}
async function actions(pages) {
  await firstSearch();
  for (const p of pages) await p.evaluate(() => bne.read("water"));
  const words = [
    "Figma",
    "Quartz",
    "Stripe",
    "Apple",
    "Sphinx",
    "Zephyr",
    "Lumora",
    "Orbit",
    "Lantern",
  ];
  for (let i = 0; i < words.length * 3; i++) {
    const r = await paired(i, (j) => search(pages[j], words[i % words.length]));
    compareSearch("warm.search", r);
  }
  const examples = [
    ["Kite", "K AY T"],
    ["Figma", "F IH G M AH"],
    ["Lumora", "L UW M AO R AH"],
    ["Shien", "SH IY EH N"],
    ["Quill", "K W IH L"],
    ["Breeze", "B R IY Z"],
    ["Aeon", "IY AA N"],
    ["Orbit", "AO R B IH T"],
    ["Lantern", "L AE N T ER N"],
  ];
  for (let i = 0; i < examples.length * 6; i++) {
    const r = await paired(i, (j) =>
      pages[j].evaluate(
        async ([word, phones]) => {
          const t = performance.now();
          const output = await bne.substitute(word, { phones, count: 20 });
          return { ms: performance.now() - t, output };
        },
        examples[i % examples.length],
      ),
    );
    assert.deepEqual(r[0].output, r[1].output);
    if (i >= examples.length)
      record(
        "warm.suggestions",
        r.map((x) => x.ms),
      );
  }
  await paging(pages);
}
async function parity(pages) {
  const moods =
    "airy lyrical playful bold grounded calm crisp round regal zen nordic future mystic island strange".split(
      " ",
    );
  let cards = 0,
    scores = 0;
  for (const [i, mood] of moods.entries()) {
    const count = [1, 7, 23, 24, 25, 31, 32, 33, 49, 64, 95, 96, 97, 99, 100][
      i
    ];
    const r = await paired(i, (j) =>
      pages[j].evaluate(
        async ({ i, count, mood }) => {
          const settle = async () => {
            while (bne.status().busy)
              await new Promise((r) => setTimeout(r, 10));
          };
          bne.explore({
            settings: { mood, length: 6 + (i % 4), seed: 100 + i },
            checked: false,
            count,
          });
          await settle();
          for (let i = 0; i < 2; i++) {
            bne.next();
            await settle();
          }
          const rows = cards();
          const fits = [];
          for (const [word] of rows.slice(0, 8)) {
            const t = performance.now(),
              out = await bne.fit(word);
            fits.push({ ms: performance.now() - t, output: out.fits });
          }
          return { rows, fits };
        },
        { i, count, mood },
      ),
    );
    assert.equal(r[0].rows.length, count * 3);
    assert.deepEqual(r[0].rows, r[1].rows);
    cards += r[0].rows.length;
    for (const [k, fit] of r[0].fits.entries()) {
      assert.equal(fit.output.length, 10);
      assert.deepEqual(fit.output, r[1].fits[k].output);
      scores += fit.output.length;
      record(
        "fit",
        r.map((x) => x.fits[k].ms),
      );
    }
  }
  return { moods: moods.length, cards, scores };
}
try {
  const report = { endpoints, browser: browser.version(), cpu, viewport };
  if (phase === "all" || phase === "startup") await startup();
  if (phase !== "startup") {
    const pages = await paired(0, (j) => open(j));
    if (phase === "all" || phase === "actions") await actions(pages);
    if (phase === "all" || phase === "parity")
      report.parity = await parity(pages);
  }
  report.medians = {};
  for (const [key, pairs] of Object.entries(samples)) {
    const [baseline, candidate] = [0, 1].map((i) =>
      median(pairs.map((p) => p[i])),
    );
    report.medians[key] = {
      n: pairs.length,
      baseline,
      candidate,
      changePercent: baseline ? 100 * (candidate / baseline - 1) : null,
    };
  }
  if (Number.isFinite(budget)) {
    // All measured timings and layout shifts are lower-is-better. Compare
    // unrounded numbers, including an increase from a zero baseline.
    report.regressions = Object.entries(report.medians)
      .filter(
        ([, m]) =>
          m.candidate > m.baseline &&
          m.candidate * 100 >= m.baseline * (100 + budget),
      )
      .map(([key]) => key);
    if (report.regressions.length) process.exitCode = 1;
  }
  if (process.env.RAW) {
    report.samples = samples;
    report.seeds = seeds;
  }
  console.log(JSON.stringify(report, null, 2));
} finally {
  await browser.close();
}
