import { chromium } from "playwright";
import AxeBuilder from "@axe-core/playwright";
import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
const browser = await chromium.launch({
  headless: true,
  executablePath:
    process.env.CHROME_PATH ||
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
});
const context = await browser.newContext({
  viewport: { width: 1280, height: 900 },
  reducedMotion: "reduce",
  serviceWorkers: "block",
});
async function fixtureRegistry(context) {
  const stats = { rdapCalls: 0, registered: 0 };
  await context.route("https://**/*", async (route) => {
    const url = new URL(route.request().url());
    if (url.hostname === "rdap.verisign.com") {
      stats.rdapCalls++;
      const domain = url.pathname.split("/").at(-1),
        taken = [...domain].reduce((s, c) => s + c.charCodeAt(0), 0) % 3 === 0;
      if (taken) stats.registered++;
      return route.fulfill({
        status: taken ? 200 : 404,
        contentType: "application/rdap+json",
        headers: { "access-control-allow-origin": "*" },
        body: JSON.stringify(taken ? { ldhName: domain } : { errorCode: 404 }),
      });
    }
    if (["dns.google", "cloudflare-dns.com"].includes(url.hostname))
      return route.fulfill({
        status: 200,
        contentType: "application/dns-json",
        headers: { "access-control-allow-origin": "*" },
        body: JSON.stringify({
          Status: 3,
          Question: [{ name: url.searchParams.get("name"), type: 2 }],
        }),
      });
    return route.abort();
  });
  return stats;
}
const primaryFixture = await fixtureRegistry(context);
const page = await context.newPage(),
  errors = [];
page.on("pageerror", (e) => errors.push(e.message));
const base = process.env.BASE_URL || "http://127.0.0.1:5188/";
await mkdir("docs/v2/screenshots", { recursive: true });
try {
  await page.goto(base);
  await page.locator(".generate-button").waitFor();
  await page.screenshot({
    path: "docs/v2/screenshots/explore-desktop.png",
    fullPage: true,
  });
  assert.ok(await page.locator("#available").isChecked());
  assert.equal(await page.locator("#composer-wrap").getAttribute("open"), null);
  await page.locator(".composer-summary").click();
  await page.locator("#letters").selectOption("8");
  await page.locator("#letters").press("Escape");
  assert.equal(await page.locator("#composer-wrap").getAttribute("open"), null);
  assert.ok(await page.locator(".composer-summary").evaluate(el => el === document.activeElement));
  await page.locator(".composer-summary").click();
  assert.equal(await page.locator("#letters").inputValue(), "8");
  await page.locator("#letters").selectOption("7");
  await page.locator(".brand").focus();
  await page.locator(".topbar").click({ position: { x: 300, y: 20 } });
  assert.equal(await page.locator("#composer-wrap").getAttribute("open"), null);
  await page.locator(".generate-button").click();
  await page.waitForFunction(
    () =>
      document.querySelector("#results").dataset.count === "24" &&
      !document.querySelector("#load-more").hidden,
  );
  const desktopLayout = await page.locator("#results").evaluate(el => ({
    columns: getComputedStyle(el).gridTemplateColumns.split(" ").length,
    top: el.getBoundingClientRect().top,
  }));
  assert.equal(desktopLayout.columns, 5);
  assert.ok(desktopLayout.top < 180);
  const initial = await page.locator("#results .name-open").allTextContents();
  await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
  await page.waitForTimeout(650);
  assert.equal(
    await page.locator("#results").getAttribute("data-count"),
    "24",
    "scroll must not load another batch",
  );
  await page.locator("#load-more").click();
  await page.waitForFunction(
    () =>
      document.querySelector("#results").dataset.count === "48" &&
      !document.querySelector("#load-more").hidden,
  );
  assert.deepEqual(
    (await page.locator("#results .name-open").allTextContents()).slice(0, 24),
    initial,
  );
  const second = await page.locator("#results .name-open").nth(1).textContent();
  await page.locator("#results [data-save-identity]").nth(1).click();
  await page.waitForFunction(
    () =>
      JSON.parse(localStorage.getItem("bne.studio.v2")).savedIdentities
        .length === 1,
  );
  const savedFirst = await page.evaluate(
    () => JSON.parse(localStorage.getItem("bne.studio.v2")).savedIdentities[0],
  );
  await page.locator("#results .pin-open").nth(1).click();
  await page.locator('#name-dialog [data-vote="1"]').click();
  assert.equal(
    await page.locator("#name-dialog #font-pair").inputValue(),
    savedFirst.fontId,
  );
  assert.equal(await page.locator("#font-pair option").count(), 60);
  await page.locator("#font-search").fill("mono");
  assert.ok((await page.locator("#font-pair option").count()) <= 4);
  await page.locator("#font-pair").selectOption("space-mono");
  await page.evaluate(() => document.fonts.ready);
  assert.ok(
    await page.evaluate(() => document.fonts.check('700 24px "Space Mono"')),
  );
  await page.locator("#font-pair").selectOption(savedFirst.fontId);
  const beforeColors = await page
    .locator("#name-dialog .color-tokens code")
    .allTextContents();
  await page
    .locator("#name-dialog #font-pair")
    .selectOption(savedFirst.fontId === "editorial" ? "precise" : "editorial");
  assert.deepEqual(
    await page.locator("#name-dialog .color-tokens code").allTextContents(),
    beforeColors,
  );
  await page.locator("#another-palette").click();
  await page.locator("#name-dialog [data-save-identity]").click();
  await page.waitForFunction(
    () =>
      JSON.parse(localStorage.getItem("bne.studio.v2")).savedIdentities
        .length === 2,
  );
  const identityDownload = page.waitForEvent("download");
  await page.locator("#export-identity").click();
  const identityExport = JSON.parse(
    await readFile(await (await identityDownload).path(), "utf8"),
  );
  assert.equal(await page.locator("#collection-count").textContent(), "2");
  const savedSnapshots = await page.evaluate(
    () => JSON.parse(localStorage.getItem("bne.studio.v2")).savedIdentities,
  );
  assert.equal(identityExport.id, savedSnapshots[0].id);
  assert.deepEqual(
    savedSnapshots[1],
    savedFirst,
    "changing the preview must not change the saved identity",
  );
  await page.locator("#name-dialog [data-close]").click();
  await page.locator("#results .pin-open").first().click();
  await page.locator('#name-dialog [data-vote="-1"]').click();
  await page.locator("#name-dialog [data-close]").click();
  await page.evaluate(() => document.fonts.ready);
  assert.ok(
    await page.evaluate(() =>
      document.fonts.check('400 24px "DM Serif Display"'),
    ),
  );
  await page.evaluate(() => scrollTo(0, 0));
  await page.screenshot({
    path: "docs/v2/screenshots/identity-board-desktop.png",
    fullPage: true,
  });
  assert.ok(
    await page.evaluate(() =>
      [...document.querySelectorAll("#results .identity-card")].every(
        (card) =>
          card.querySelector(".identity-blocks").getBoundingClientRect()
            .bottom <=
          card.getBoundingClientRect().bottom + 1,
      ),
    ),
  );
  const unsorted = await page.locator("#results .name-open").allTextContents();
  await page.locator("#rerank-results").click();
  await page.locator("#original-results").waitFor();
  assert.equal(
    await page.locator("#results .name-open").first().textContent(),
    second,
  );
  await page.locator("#original-results").click();
  assert.deepEqual(
    await page.locator("#results .name-open").allTextContents(),
    unsorted,
  );
  await page.locator("#results .name-open").first().click();
  await page.locator("#name-dialog .contrast-report").waitFor();
  assert.equal(
    await page.locator("#name-dialog .contrast-report tbody tr").count(),
    5,
  );
  assert.ok(
    (
      await page.locator("#name-dialog .contrast-report").textContent()
    ).includes("5/5"),
  );
  const firstColor = await page
    .locator("#name-dialog .color-tokens code")
    .first()
    .textContent();
  await page.locator("#another-palette").click();
  await page.locator("#another-palette").click();
  assert.notEqual(
    await page.locator("#name-dialog .color-tokens code").first().textContent(),
    firstColor,
  );
  await page.locator("#name-dialog [data-close]").click();
  await page.locator('[data-tab="read"]').click();
  await page.locator("#read-word").fill("Clerfi");
  await page.locator("#read-form button[type=submit]").click();
  await page.locator("#word-reading .spectrum").waitFor();
  assert.equal(
    await page.locator("#word-reading .spectrum [role=meter]").count(),
    10,
  );
  assert.match(await page.locator("#word-reading").textContent(), /clerical/);
  await page.locator("#word-reading .interpretation summary").click();
  await page
    .locator("#association-note")
    .fill("Friendly but precise — my interpretation.");
  await page.locator('[data-interpretation="playful"]').fill("85");
  await page.locator("#save-interpretation").click();
  await page.locator("#use-feelings").click();
  assert.equal(await page.locator('[data-mix="playful"]').inputValue(), "85");
  await page.locator('[data-tab="collections"]').click();
  await page.locator("#collection-select").selectOption({ index: 2 });
  assert.equal(
    await page.locator("#collection-results").getAttribute("data-count"),
    "48",
  );
  await page.locator("#rerank-collection").click();
  await page.locator("#original-collection").waitFor();
  assert.equal(
    await page.locator("#collection-results .name-open").first().textContent(),
    second,
  );
  const exported = page.waitForEvent("download");
  await page.locator("#export").click();
  const file = await exported;
  const backup = JSON.parse(await readFile(await file.path(), "utf8"));
  assert.equal(backup.collections[0].items.length, 48);
  assert.equal(Object.keys(backup.feedback).length, 2);
  assert.equal(
    Object.values(backup.interpretations)[0].note,
    "Friendly but precise — my interpretation.",
  );
  assert.deepEqual(backup.savedIdentities, savedSnapshots);
  await page.reload();
  await page.locator('[data-tab="collections"]').click();
  assert.match(
    await page.locator("#taste-summary").textContent(),
    /1 liked · 1 passed/,
  );
  await page.locator("#collection-select").selectOption({ index: 2 });
  assert.deepEqual(
    await page.evaluate(
      () => JSON.parse(localStorage.getItem("bne.studio.v2")).savedIdentities,
    ),
    savedSnapshots,
  );
  await page.locator("#collection-select").selectOption("identities");
  assert.equal(await page.locator("#collection-results .pin").count(), 2);
  await page.locator("#collection-results .pin-open").first().click();
  assert.equal(
    await page.locator("#font-pair").inputValue(),
    savedSnapshots[0].fontId,
  );
  assert.deepEqual(
    await page.locator("#name-dialog .color-tokens code").allTextContents(),
    [
      "canvas",
      "ink",
      "accent",
      "accentText",
      "onAccent",
      "support",
      "onSupport",
    ].map((k) => savedSnapshots[0].palette[k]),
  );
  await page.locator("#name-dialog [data-close]").click();
  await page.locator("#collection-select").selectOption({ index: 2 });
  await page.locator("#continue-collection").click();
  await page.waitForFunction(
    () =>
      document.querySelector("#results").dataset.count === "72" &&
      !document.querySelector("#load-more").hidden,
  );
  const axeDesktop = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
    .analyze();
  assert.deepEqual(
    axeDesktop.violations.map((v) => ({
      id: v.id,
      nodes: v.nodes.map((n) => n.target),
    })),
    [],
  );
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => scrollTo(0, 0));
  await page.locator(".composer-summary").click();
  assert.ok(await page.locator("#letters").isVisible());
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.locator("#letters").press("Escape");
  await page.locator("#results-count").click();
  assert.equal(await page.locator('[data-cycle]').count(), 0);
  await page.locator('#results-tools [data-look="original"]').click();
  assert.equal(await page.locator("#name-dialog").evaluate(el => el.open), false);
  await page.locator('#results-tools [data-look="new"]').click();
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 844 });
    const controls = await page.locator('#results-tools .look-switch').boundingBox();
    assert.ok(controls.x >= 0 && controls.x + controls.width <= width);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  }
  await page.evaluate(() => scrollTo(0, 0));
  await page.locator("#results-count").click();
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({
    path: "docs/v2/screenshots/identity-board-mobile.png",
    fullPage: true,
  });
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  assert.ok(
    await page.evaluate(() =>
      [...document.querySelectorAll("#results .identity-card")].every(
        (card) =>
          card.querySelector(".identity-blocks").getBoundingClientRect()
            .bottom <=
          card.getBoundingClientRect().bottom + 1,
      ),
    ),
  );
  const boardAxe = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
    .analyze();
  assert.deepEqual(
    boardAxe.violations.map((v) => ({
      id: v.id,
      nodes: v.nodes.map((n) => n.target),
    })),
    [],
  );
  await page.locator('[data-tab="read"]').click();
  await page.locator("#read-word").fill("Poison");
  await page.locator("#read-form button[type=submit]").click();
  await page.locator("#word-reading .spectrum").waitFor();
  assert.match(await page.locator("#word-reading").textContent(), /toxicity/);
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  await page.screenshot({
    path: "docs/v2/screenshots/reading-mobile.png",
    fullPage: true,
  });
  const axeMobile = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
    .analyze();
  assert.deepEqual(
    axeMobile.violations.map((v) => ({
      id: v.id,
      nodes: v.nodes.map((n) => n.target),
    })),
    [],
  );
  // Exercise availability filtering through the real worker, with deterministic provider fixtures.
  const checkedContext = await browser.newContext({
    viewport: { width: 1280, height: 900 },
    serviceWorkers: "block",
  });
  const fixture = await fixtureRegistry(checkedContext);
  const checkedPage = await checkedContext.newPage();
  checkedPage.on("pageerror", (e) => errors.push(e.message));
  await checkedPage.goto(base);
  await checkedPage.locator(".generate-button").click();
  await checkedPage.waitForFunction(
    () =>
      document.querySelector("#results").dataset.count === "24" &&
      !document.querySelector("#load-more").hidden,
  );
  assert.ok(fixture.rdapCalls >= 24);
  assert.ok(fixture.registered > 0);
  assert.equal(
    await checkedPage.locator("#results .domain-status.available").count(),
    24,
  );
  const compareCard = checkedPage.locator("#results .pin").first();
  const appearance = (card) => card.locator(".identity-card").evaluate(el => ({
    font: el.dataset.font,
    layout: el.dataset.layout,
    casing: el.dataset.casing,
    wordmark: ["--word-size", "--tracking", "--accent-share"].map(key => el.style.getPropertyValue(key)),
    colors: ["--canvas", "--ink", "--accent", "--support"].map(key => el.style.getPropertyValue(key)),
  }));
  const newAppearance = await appearance(compareCard);
  const namesBefore = await checkedPage.locator('#results .name-open').allTextContents();
  const collectionBefore = await checkedPage.evaluate(() => JSON.parse(localStorage.getItem('bne.studio.v2')).collections[0]);
  await compareCard.locator("[data-save-identity]").click();
  const newSaved = await checkedPage.evaluate(() => JSON.parse(localStorage.getItem("bne.studio.v2")).savedIdentities[0]);
  await checkedPage.locator('#results-tools [data-look="original"]').click();
  const oldAppearance = await appearance(compareCard);
  assert.notDeepEqual(oldAppearance, newAppearance);
  assert.deepEqual(await checkedPage.locator('#results .name-open').allTextContents(), namesBefore);
  assert.deepEqual(await checkedPage.evaluate(() => JSON.parse(localStorage.getItem('bne.studio.v2')).collections[0]), collectionBefore);
  assert.equal(await compareCard.locator("[data-save-identity]").getAttribute("aria-pressed"), "false");
  await compareCard.locator("[data-save-identity]").click();
  await compareCard.locator(".pin-open").click();
  assert.equal(await checkedPage.locator("#font-pair").inputValue(), oldAppearance.font);
  assert.equal(await checkedPage.locator("#name-dialog [data-save-identity]").getAttribute("aria-pressed"), "true");
  await checkedPage.locator("#name-dialog [data-close]").click();
  const lookSnapshots = await checkedPage.evaluate(() => JSON.parse(localStorage.getItem("bne.studio.v2")).savedIdentities);
  assert.equal(lookSnapshots.length, 2);
  assert.deepEqual(lookSnapshots[1], newSaved);
  await checkedPage.locator('#results-tools [data-look="new"]').click();
  assert.deepEqual(await appearance(compareCard), newAppearance);
  await checkedPage.locator("#load-more").click();
  await checkedPage.waitForFunction(() => document.querySelector("#results").dataset.count === "48" && !document.querySelector("#load-more").hidden);
  assert.deepEqual(await appearance(compareCard), newAppearance);
  await checkedPage.locator('[data-tab="collections"]').click();
  await checkedPage.locator("#collection-select").selectOption("identities");
  assert.equal(await checkedPage.locator('#collection-look').isVisible(), false);
  assert.equal(await checkedPage.locator('[data-cycle]').count(), 0);
  assert.deepEqual(await appearance(checkedPage.locator('#collection-results .pin').first()), oldAppearance);
  assert.deepEqual(await appearance(checkedPage.locator('#collection-results .pin').nth(1)), newAppearance);
  await checkedPage.reload();
  await checkedPage.locator('[data-tab="collections"]').click();
  assert.deepEqual(await checkedPage.evaluate(() => JSON.parse(localStorage.getItem("bne.studio.v2")).savedIdentities), lookSnapshots);
  // Older collections must use their own brief, even for the same word and
  // after the user selects a different mood in Explore.
  const oldSnapshot = lookSnapshots[0];
  await checkedPage.evaluate(({collection, oldSnapshot}) => {
    const state = JSON.parse(localStorage.getItem('bne.studio.v2'));
    state.collections = ['calm', 'future'].map(mood => ({...collection, id:`climate-${mood}`,title:mood,
      settings:{...collection.settings,feelingTarget:{[mood]:1}},
      items:[{name:oldSnapshot.name,phones:oldSnapshot.phones,source:oldSnapshot.readingSource,identity:oldSnapshot}]}));
    localStorage.setItem('bne.studio.v2',JSON.stringify(state));
  },{collection:collectionBefore,oldSnapshot});
  await checkedPage.reload();
  await checkedPage.locator('[data-tab="collections"]').click();
  await checkedPage.locator('#collection-select').selectOption('climate-calm');
  await checkedPage.locator('#collection-look [data-look="new"]').click();
  const calmLook=await appearance(checkedPage.locator('#collection-results .pin').first());
  await checkedPage.locator('#collection-select').selectOption('climate-future');
  const futureLook=await appearance(checkedPage.locator('#collection-results .pin').first());
  assert.notEqual(calmLook.font,futureLook.font);
  assert.notDeepEqual(calmLook.colors,futureLook.colors);
  await checkedPage.locator('[data-tab="explore"]').click();
  await checkedPage.locator('[data-feeling="future"]').click();
  await checkedPage.locator('[data-tab="collections"]').click();
  await checkedPage.locator('#collection-select').selectOption('climate-calm');
  assert.deepEqual(await appearance(checkedPage.locator('#collection-results .pin').first()),calmLook);
  assert.deepEqual(await checkedPage.evaluate(() => JSON.parse(localStorage.getItem("bne.studio.v2")).savedIdentities),lookSnapshots);
  const legacy = {
    version: 1,
    saved: { "numi.com": { name: "Numi", domain: "numi.com", addedAt: 1 } },
  };
  await checkedPage.locator("#import").setInputFiles({
    name: "v1.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(legacy)),
  });
  await checkedPage.waitForFunction(
    () => document.querySelector("#collection-results").dataset.count === "1" &&
      document.querySelector("#collection-results .name-open")?.textContent === "Numi",
  );
  assert.equal(
    await checkedPage.locator("#collection-results .name-open").textContent(),
    "Numi",
  );
  await checkedPage.locator("#import").setInputFiles({
    name: "invalid.json",
    mimeType: "application/json",
    buffer: Buffer.from('{"version":2,"collections":"bad"}'),
  });
  assert.match(
    await checkedPage.locator("#notice").textContent(),
    /not a valid/,
  );
  assert.equal(
    await checkedPage.locator("#collection-results .name-open").textContent(),
    "Numi",
  );
  await checkedContext.close();
  assert.deepEqual(errors, []);
  const result = {
    passed: true,
    identitySnapshotsAndVariants: true,
    appLevelLookComparison: true,
    browseSwitchersRemoved: true,
    lookComparisonPreservesSavedSnapshots: true,
    collectionClimateIndependentOfCurrentControls: true,
    fontPairingAndLoading: true,
    batchSize: 24,
    compactLayout: { desktop: desktopLayout, tuneDismissal: true, mobileTuneOverflow: false },
    explicitLoadMore: true,
    scrollDoesNotLoad: true,
    tasteSortAndRestore: true,
    backupAndReload: true,
    continueSearch: true,
    multiFeelingReading: true,
    paletteVariation: true,
    meaningNotes: true,
    availabilityFilter: {
      fixture: true,
      rdapCalls: fixture.rdapCalls + primaryFixture.rdapCalls,
      registeredHidden: fixture.registered + primaryFixture.registered,
      enabledThroughout: true,
    },
    legacyImport: true,
    invalidImportPreservesData: true,
    mobileOverflow: false,
    axeViolations: 0,
    consoleErrors: errors,
  };
  await writeFile(
    "docs/v2/browser-verification.json",
    JSON.stringify(result, null, 2) + "\n",
  );
  console.log(result);
} finally {
  await browser.close();
}
