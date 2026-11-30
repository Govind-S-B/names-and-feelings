import { chromium } from "playwright";
import assert from "node:assert/strict";
import { writeFile, mkdir } from "node:fs/promises";

// A bounded live-provider smoke check. Run explicitly; ordinary tests use provider fixtures.
const browser = await chromium.launch({
  headless: true,
  executablePath:
    process.env.CHROME_PATH ||
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
});
const context = await browser.newContext({
  viewport: { width: 1280, height: 900 },
  serviceWorkers: "block",
});
const page = await context.newPage(),
  errors = [],
  calls = { rdap: 0, dns: 0 };
page.on("pageerror", (e) => errors.push(e.message));
page.on("request", (r) => {
  if (r.url().includes("rdap.verisign.com")) calls.rdap++;
  if (/dns.google|cloudflare-dns.com/.test(r.url())) calls.dns++;
});
const batches = [];
await mkdir("docs/v2/screenshots", { recursive: true });
try {
  await page.goto(process.env.BASE_URL || "http://127.0.0.1:5188/");
  const mixes = [
    { calm: 0.8, playful: 0.35 },
    { grounded: 0.9, bold: 0.55 },
    { crisp: 0.8, airy: 0.65 },
    { mystic: 0.9, lyrical: 0.65 },
    { future: 1 },
  ];
  for (const mix of (process.env.LIVE_CALM_ONLY ? mixes.slice(0, 1) : mixes)) {
    await page.locator('[data-tab="explore"]').click();
    await page.locator("#composer-wrap").evaluate((e) => (e.open = true));
    for (const feeling of Object.keys(mix)) {
      const button = page.locator(`[data-mood="${feeling}"]`);
      if ((await button.getAttribute("aria-pressed")) !== "true")
        await button.click();
    }
    const selected = await page
      .locator('[data-mood][aria-pressed="true"]')
      .evaluateAll((buttons) => buttons.map((b) => b.dataset.mood));
    for (const feeling of selected)
      if (!(feeling in mix))
        await page.locator(`[data-mood="${feeling}"]`).click();
    await page.locator("#composer-wrap").evaluate((e) => (e.open = true));
    for (const [f, strength] of Object.entries(mix))
      await page.locator(`[data-mix="${f}"]`).fill(String(strength * 100));
    assert.ok(await page.locator("#config-checked").isChecked());
    await page.locator(".generate-button").click();
    await page.waitForFunction(
      () =>
        document.querySelector("#results").dataset.count === "24" &&
        !document.querySelector("#load-more").hidden,
      null,
      { timeout: 120000 },
    );
    const collection = await page.evaluate(
      () => JSON.parse(localStorage.getItem("names-and-feelings.studio.v3")).collections[0],
    );
    assert.equal(collection.checked, true);
    assert.equal(collection.items.length, 24);
    assert.ok(
      collection.items.every(
        (i) =>
          i.domain.status === "possibly available" &&
          i.domain.source === "rdap",
      ),
    );
    batches.push(collection);
    await writeFile(
      `docs/v2/${process.env.LIVE_CALM_ONLY ? "offline-live-calm" : "live-verification"}.json`,
      JSON.stringify(
        {
          checkedAt: new Date().toISOString(),
          passed: false,
          filterEnabledThroughout: true,
          calls,
          batches,
          errors,
        },
        null,
        2,
      ) + "\n",
    );
    console.log(
      JSON.stringify({
        mix,
        names: collection.items.map((i) => i.name),
        count: collection.items.length,
        calls,
      }),
    );
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({
      path: `docs/v2/screenshots/${process.env.LIVE_CALM_ONLY ? "offline-live" : "live"}-${Object.keys(mix).join("-")}.png`,
      fullPage: true,
    });
  }
  assert.deepEqual(errors, []);
  await writeFile(
    `docs/v2/${process.env.LIVE_CALM_ONLY ? "offline-live-calm" : "live-verification"}.json`,
    JSON.stringify(
      {
        checkedAt: new Date().toISOString(),
        passed: true,
        filterEnabledThroughout: true,
        calls,
        batches,
        errors,
      },
      null,
      2,
    ) + "\n",
  );
} finally {
  await browser.close();
}
