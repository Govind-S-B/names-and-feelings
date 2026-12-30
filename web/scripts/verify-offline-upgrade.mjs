// Compare an older Pages build with the current output on the same origin.
// No external domain requests, real profiles or persistent browser state.
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile, readdir } from "node:fs/promises";
import { resolve, extname, sep } from "node:path";
import { chromium, firefox, webkit } from "playwright";

assert.ok(
  process.argv[2],
  "Supply the previous build directory, e.g. ../old/web/dist",
);
const old = resolve(process.argv[2]);
const current = resolve("web/dist");
const assets = JSON.parse(await readFile("web/docs/bundle-size.json", "utf8"));
const optional = (path) => /\.(bin|woff2?)$/.test(path);
const pack = assets.assets.filter((x) => optional(x.path));
const all = pack.map((x) => x.path).sort();
const prefix = "/names-and-feelings/";
const name = "naf-assets-" + assets.version;
const types = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".wasm": "application/wasm",
  ".css": "text/css",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".svg": "image/svg+xml",
};
let directory = old,
  disconnected = false,
  fail = false;
const downloads = [];
const server = createServer(async (req, res) => {
  try {
    const pathname = new URL(req.url, "http://localhost").pathname;
    if (!pathname.startsWith(prefix)) throw Error();
    const path = pathname.slice(prefix.length) || "index.html";
    const file = resolve(directory, path);
    if (!file.startsWith(directory + sep)) throw Error();
    // Some browser drivers block page requests but allow the worker
    // through. Disconnect the fixture server as well for a real outage.
    if (disconnected) return res.destroy();
    if (directory === current && fail === "shell" && path === "index.html") {
      res.writeHead(503);
      res.end();
      return;
    }
    if (directory === current && optional(path)) {
      downloads.push(path);
      if (fail === "retry" && path.endsWith(".bin")) {
        res.writeHead(503);
        res.end();
        return;
      }
    }
    const bytes = await readFile(file);
    res.writeHead(200, {
      "Content-Type": types[extname(path)] ?? "application/octet-stream",
      "Cache-Control": "no-store",
    });
    res.end(bytes);
  } catch {
    res.writeHead(404);
    res.end();
  }
});
const channel = process.env.BROWSER ?? "chrome";
const type = { chrome: chromium, firefox, webkit }[channel];
assert.ok(type, "Choose chrome, firefox or webkit");
const previousAssets = new Set(
  (await readdir(resolve(old, "assets"))).map((name) => "assets/" + name),
);
const browser = await type.launch(channel === "chrome" ? { channel } : {});
console.log(channel, browser.version());
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const base = "http://127.0.0.1:" + server.address().port + prefix;
async function visit(ctx) {
  const page = await ctx.newPage();
  await page.goto(base);
  await page.waitForFunction(
    () =>
      window.bne && !bne.status().busy && navigator.serviceWorker.controller,
  );
  await page.evaluate(() => document.fonts.ready);
  return page;
}
function fetchPack(page) {
  return page.evaluate(async () => {
    const { active } = await navigator.serviceWorker.ready;
    const channel = new MessageChannel();
    return new Promise((resolve, reject) => {
      const timer = setTimeout(
        () => reject(Error("Offline pack timeout")),
        15000,
      );
      channel.port1.onmessage = (e) => {
        clearTimeout(timer);
        resolve(e.data);
      };
      active.postMessage("offline-pack", [channel.port2]);
    });
  });
}
async function cached(page, key) {
  return page.evaluate(
    async ({ key, prefix }) => {
      const names = await caches.keys();
      const id = key ?? names.find((k) => k.startsWith("naf-assets-"));
      if (!id || !names.includes(id)) return [];
      return (await (await caches.open(id)).keys())
        .map((x) => new URL(x.url).pathname.slice(prefix.length))
        .sort();
    },
    { key, prefix },
  );
}
async function update(page) {
  return page.evaluate(async () => {
    const r = await navigator.serviceWorker.ready;
    await r.update();
    const next = r.installing ?? r.waiting;
    if (!next) throw Error("A different service worker is required");
    if (next.state === "installing")
      await new Promise((ok, reject) => {
        const timer = setTimeout(() => reject(Error("Install timeout")), 15000);
        next.addEventListener(
          "statechange",
          () => {
            clearTimeout(timer);
            ok();
          },
          { once: true },
        );
      });
    return next.state;
  });
}
async function trial(mode) {
  const ctx = await browser.newContext();
  const errors = [];
  ctx.on("page", (page) =>
    page.on("pageerror", (error) => errors.push(error.message)),
  );
  ctx.on("request", (r) => {
    if (r.url().startsWith("http") && !r.url().startsWith(base))
      errors.push(r.url());
  });
  try {
    disconnected = false;
    directory = old;
    fail = false;
    let page = await visit(ctx);
    const saved = await page.evaluate(async () => {
      const word = document.querySelector("#results .pin").dataset.name;
      await bne.save(word);
      await bne.flush();
      return word;
    });
    const full = mode !== "partial";
    if (full) assert.equal(await fetchPack(page), true);
    else {
      // Exercise assets fetched on demand without an offline request.
      const common = all
        .filter((path) => path.endsWith(".woff2") && previousAssets.has(path))
        .slice(0, 2);
      await page.evaluate(async (list) => {
        for (const path of list) await (await fetch(path)).arrayBuffer();
      }, common);
    }
    const original = await cached(page);
    assert.ok(original.length >= 2);
    if (full) assert.equal(original.length, all.length);
    else assert.ok(!original.some((f) => f.endsWith(".bin")));
    const expected = all.filter((path) => original.includes(path));
    const missing = all.filter((path) => !original.includes(path));
    directory = current;
    if (mode === "retry" || mode === "shell") {
      fail = mode;
      assert.equal(await update(page), "redundant");
      assert.deepEqual(await cached(page), original);
      const remaining = await page.evaluate(() => caches.keys());
      assert.ok(!remaining.some((k) => k.endsWith(assets.version)));
      disconnected = true;
      await ctx.setOffline(true);
      assert.match(
        await page.evaluate(
          async () => (await bne.read("water")).reading.source,
        ),
        /CMU/i,
      );
      disconnected = false;
      await ctx.setOffline(false);
      fail = false;
    }
    downloads.length = 0;
    assert.equal(await update(page), "installed");
    assert.deepEqual(downloads.sort(), full ? missing : []);
    assert.deepEqual(await cached(page, name), full ? all : expected);
    await page.close();
    disconnected = true;
    await ctx.setOffline(true);
    page = await visit(ctx);
    const activeKeys = await page.evaluate(() => caches.keys());
    assert.ok(activeKeys.includes("naf-shell-" + assets.version));
    assert.ok(activeKeys.every((k) => k.endsWith(assets.version)));
    const result = await page.evaluate(async () => ({
      names: bne
        .library()
        .cards.filter((v) => v.saved)
        .map((v) => v.card.name),
      fits: (await bne.fit("Figma")).fits.length,
      online: navigator.onLine,
    }));
    assert.deepEqual(result, { names: [saved], fits: 10, online: false });
    if (full) {
      assert.equal(await fetchPack(page), true);
      assert.match(
        await page.evaluate(
          async () => (await bne.read("water")).reading.source,
        ),
        /CMU/i,
      );
    }
    assert.deepEqual(await cached(page, name), full ? all : expected);
    assert.deepEqual(errors, []);
    const sum = (paths) =>
      pack
        .filter((x) => paths.includes(x.path))
        .reduce((n, x) => n + x.gzip, 0);
    console.log({
      mode,
      reused: expected.length,
      downloaded: downloads.length,
      gzip: sum(downloads),
      wholePack: sum(all),
    });
  } finally {
    await ctx.close();
  }
}
try {
  for (const mode of ["partial", "full", "retry", "shell"]) await trial(mode);
} finally {
  await browser.close();
  server.close();
}
