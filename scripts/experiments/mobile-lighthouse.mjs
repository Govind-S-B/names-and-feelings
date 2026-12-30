import puppeteer from "puppeteer-core";
import lighthouse from "lighthouse";
import { launch } from "chrome-launcher";
import assert from "node:assert/strict";
// Optional lab tools. See docs/v2/browser-performance.md for the exact
// versions. Each line on stdout is one fresh Chrome run.
const endpoints = process.argv.slice(2);
assert.equal(endpoints.length, 2, "Supply baseline and release URLs");
// Lighthouse reports zero transfer size for resources handed to a service
// worker. Count what the local preview actually served as a separate metric.
const countBytes = process.env.COUNT_BYTES === "1";
async function transfers(url) {
  const stats = new URL("__stats?reset", url);
  assert.equal(
    stats.hostname,
    "127.0.0.1",
    "Use the local Pages preview for byte counters",
  );
  const res = await fetch(stats);
  assert.ok(res.ok);
  return res.json();
}
const trials = Number(process.env.TRIALS || 14);
assert.ok(Number.isSafeInteger(trials) && trials > 0);
for (let i = 0; i < trials; i++) {
  for (const url of i % 2 ? [...endpoints].reverse() : endpoints) {
    const chrome = await launch({
      chromeFlags: [
        "--headless=new",
        "--disable-background-networking",
        "--disable-extensions",
        "--disable-sync",
        "--no-first-run",
        "--disable-default-apps",
        "--disable-component-update",
      ],
    });
    try {
      const browser = await puppeteer.connect({
        browserURL: "http://127.0.0.1:" + chrome.port,
        defaultViewport: null,
      });
      const page = await browser.newPage();
      await page.evaluateOnNewDocument(
        (seed) => {
          const orig = crypto.getRandomValues.bind(crypto);
          crypto.getRandomValues = (x) =>
            x instanceof Uint32Array ? x.fill(seed) : orig(x);
          let m = seed;
          Math.random = () => (m = (m * 48271) % 2147483647) / 2147483647;
        },
        [42, 7, 91, 2025, 1346, 11, 13][i % 7],
      );
      if (countBytes) await transfers(url);
      const { lhr } = await lighthouse(
        url,
        {
          port: chrome.port,
          logLevel: "error",
          onlyCategories: [
            "performance",
            "accessibility",
            "best-practices",
            "seo",
          ],
          output: "json",
          disableStorageReset: false,
        },
        undefined,
        page,
      );
      const details = {
        url,
        i,
        categories: Object.fromEntries(
          Object.entries(lhr.categories).map(([name, v]) => [name, v.score]),
        ),
        metrics: Object.fromEntries(
          [
            "first-contentful-paint",
            "largest-contentful-paint",
            "speed-index",
            "total-blocking-time",
            "cumulative-layout-shift",
            "interactive",
            "total-byte-weight",
          ].map((k) => [k, lhr.audits[k]?.numericValue]),
        ),
        warnings: lhr.runWarnings,
        issues: Object.entries(lhr.audits)
          .filter(
            ([k, v]) =>
              v.score === 0 &&
              !["manual", "informative"].includes(v.scoreDisplayMode),
          )
          .map(([k]) => k),
      };
      if (countBytes) {
        const rows = await transfers(url);
        assert.ok(
          rows.length > 0 &&
            rows.every((row) => Number.isFinite(row.encodedBytes)),
        );
        const sum = (rows) => rows.reduce((n, row) => n + row.encodedBytes, 0);
        details.metrics["preview-transfer-bytes"] = sum(rows);
        details.transfers = rows.map((row) => [
          row.path.split("/").at(-1) || "/",
          row.encodedBytes,
        ]);
      }
      console.log(JSON.stringify(details));
      await browser.disconnect();
    } finally {
      await chrome.kill();
    }
  }
}
