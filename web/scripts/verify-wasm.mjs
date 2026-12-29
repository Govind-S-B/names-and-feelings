import assert from "node:assert/strict";
import { mkdtemp, rm, readFile, readdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { preview } from "vite";
import { chromium } from "playwright";
import { generate, MoodSpace } from "../../core/generator.ts";
const directory = await mkdtemp(join(tmpdir(), "bne-wasm-browser-"));
process.env.BNE_DB_PATH = join(directory, "profiles.sqlite");
const server = await preview({
  root: resolve("web"),
  configFile: resolve("web/vite.config.ts"),
  preview: { host: "127.0.0.1", port: 0 },
  logLevel: "error",
});
let browser;
try {
  const assets = await readdir("web/dist/assets");
  const wasm = assets.filter(
    (f) => f.startsWith("runtime-") && f.endsWith(".wasm"),
  );
  assert.equal(assets.filter((f) => /^rank-.*\.wasm$/.test(f)).length, 1);
  assert.equal(wasm.length, 1);
  assert.match(wasm[0], /^runtime-[\w-]+\.wasm$/);
  const module = new WebAssembly.Module(
    await readFile(join("web/dist/assets", wasm[0])),
  );
  assert.deepEqual(
    WebAssembly.Module.exports(module)
      .map((x) => x.name)
      .sort(),
    ["a", "b", "f", "memory", "z"],
  );
  assert.equal(
    WebAssembly.Module.customSections(module, "name").length,
    0,
    "no symbol names",
  );
  assert.equal(
    assets.filter((f) => f.endsWith(".map")).length,
    0,
    "no public source maps",
  );
  const base = `http://127.0.0.1:${server.httpServer.address().port}/`;
  browser = await chromium.launch({
    headless: true,
    executablePath:
      process.env.CHROME_PATH ||
      "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  });
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    reducedMotion: "reduce",
  });
  await context.addInitScript(() => {
    if (!localStorage.getItem("names-and-feelings.studio.v4"))
      localStorage.setItem(
        "names-and-feelings.studio.v4",
        JSON.stringify({
          version: 4,
          collections: [],
          savedIdentities: [],
          preferences: { autoLoad: false, randomOnStart: false },
        }),
      );
  });
  const page = await context.newPage(),
    errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(base);
  await page.waitForFunction(() => !!window.bne);
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller)
      await new Promise((resolve) =>
        navigator.serviceWorker.addEventListener("controllerchange", resolve, {
          once: true,
        }),
      );
  });
  assert.equal(
    await page.evaluate(async () => {
      for (const key of await caches.keys()) {
        const entries = await (await caches.open(key)).keys();
        if (entries.some((r) => r.url.endsWith(".wasm"))) return true;
      }
      return false;
    }),
    true,
    "WASM is cached for offline use",
  );
  const settings = {
      moodMix: { calm: 0.8, playful: 0.4 },
      length: 7,
      seed: 42,
    },
    config = { settings, checked: false, count: 24 };
  const expected = generate(settings, 48);
  const settled = (count) =>
    page.waitForFunction(
      (n) => !bne.status().busy && bne.history()[0]?.items.length === n,
      count,
    );
  await page.evaluate((c) => bne.explore(c), config);
  await settled(24);
  await page.evaluate(() => bne.next());
  await settled(48);
  assert.deepEqual(
    await page.evaluate(() => bne.history()[0].items.map((i) => i.name)),
    expected,
  );
  assert.deepEqual(
    await page.evaluate(({ word, settings }) => bne.judge(word, settings), {
      word: expected[0],
      settings,
    }),
    new MoodSpace(settings).judge(expected[0]),
  );
  await page.evaluate(() => bne.flush());
  await page.screenshot({ path: "/tmp/name-explorer-wasm-mobile.png" });
  await context.setOffline(true);
  await page.reload();
  try {
    await page.waitForFunction(() => !!window.bne, {}, { timeout: 10000 });
  } catch (error) {
    console.log(
      "Offline diagnostics",
      errors,
      await page.locator("body").innerText(),
    );
    await page.screenshot({
      path: "/tmp/name-explorer-wasm-offline-error.png",
    });
    throw error;
  }
  assert.deepEqual(
    await page.evaluate(() => bne.history()[0].items.map((i) => i.name)),
    expected,
  );
  await page.evaluate((c) => bne.explore(c), {
    ...config,
    settings: { ...settings, seed: 7 },
  });
  await settled(24);
  assert.deepEqual(
    await page.evaluate(() => bne.history()[0].items.map((i) => i.name)),
    generate({ ...settings, seed: 7 }, 24),
  );
  await page.evaluate(() => bne.next());
  await settled(48);
  assert.deepEqual(
    await page.evaluate(() => bne.history()[0].items.map((i) => i.name)),
    generate({ ...settings, seed: 7 }, 48),
  );
  assert.ok(
    await page.evaluate(() => bne.judge("Lumora")),
    "offline analysis instantiates cached WASM",
  );
  const offlineFit = await page.evaluate(
    async () => (await bne.fit("Figma")).fits,
  );
  assert.equal(offlineFit.length, 10);
  // A supported spelling works before the optional dictionary has been fetched.
  assert.ok(await page.evaluate(() => bne.quickSearch("Figma")));
  await page.waitForFunction(() => !bne.status().busy);
  assert.equal(await page.locator("#results .pin").count(), 24);
  assert.deepEqual(errors, []);
  await context.close();

  // Simulate a missing analysis accelerator on the first query, then allow retry.
  const fallback = await browser.newContext({ serviceWorkers: "block" });
  let attempts = 0;
  await fallback.route("**/rank-*.wasm", (route) =>
    ++attempts === 1 ? route.abort() : route.continue(),
  );
  const backup = await fallback.newPage();
  await backup.goto(base);
  await backup.waitForFunction(() => window.bne && !bne.status().busy);
  for (const trial of [1, 2, 3]) {
    const fits = await backup.evaluate(
      async () => (await bne.fit("Figma")).fits,
    );
    assert.deepEqual(fits, offlineFit);
    assert.equal(attempts, Math.min(trial, 2));
  }
  await fallback.close();
  const failure = await browser.newContext({ serviceWorkers: "block" });
  await failure.addInitScript(() =>
    localStorage.setItem(
      "names-and-feelings.studio.v4",
      JSON.stringify({
        version: 4,
        collections: [],
        preferences: { autoLoad: false, randomOnStart: false },
      }),
    ),
  );
  await failure.route("**/*.wasm", (r) => r.abort());
  const failed = await failure.newPage();
  await failed.goto(base);
  await failed.waitForFunction(() => !!window.bne);
  await failed.evaluate((c) => bne.explore(c), config);
  await failed.waitForFunction(() => bne.status().paused && !bne.status().busy);
  assert.match(
    await failed.locator("#search-status").innerText(),
    /fetch|engine/i,
  );
  await failure.unroute("**/*.wasm");
  await failed.evaluate(() => bne.resume());
  await failed.waitForFunction(
    () => !bne.status().busy && bne.history()[0]?.items.length === 24,
  );
  assert.deepEqual(
    await failed.evaluate(() => bne.history()[0].items.map((i) => i.name)),
    expected.slice(0, 24),
  );
  await failure.close();
  console.log(
    "WASM browser checks passed: stripped artifact, exact generation and paging, mobile render, offline generation and exact search, analysis fallback, download failure and retry.",
  );
} finally {
  await browser?.close();
  await new Promise((resolve) => server.httpServer.close(resolve));
  await rm(directory, { recursive: true, force: true });
}
