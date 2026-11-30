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
  await context.addInitScript(()=>{if(!localStorage.getItem('names-and-feelings.studio.v3'))localStorage.setItem('names-and-feelings.studio.v3',JSON.stringify({version:3,collections:[],savedIdentities:[],feedback:{},interpretations:{},preferences:{autoLoad:false,randomOnStart:false}}));});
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
  await page.waitForFunction(()=>!!window.bne);
  await page.locator(".generate-button").waitFor();
  await page.screenshot({
    path: "docs/v2/screenshots/explore-desktop.png",
    fullPage: true,
  });
  assert.ok(await page.locator("#config-checked").isChecked());
  assert.equal(await page.locator("#composer-wrap").getAttribute("open"), null);
  await page.locator(".composer-summary").click();
  await page.locator("#tune-sound > summary").click();
  await page.locator("#letters").fill("8");await page.locator("#letters").press("Tab");
  await page.locator("#letters").press("Escape");
  assert.equal(await page.locator("#composer-wrap").getAttribute("open"), null);
  assert.ok(await page.locator(".composer-summary").evaluate(el => el === document.activeElement));
  await page.locator(".composer-summary").click();
  assert.equal(await page.locator("#letters").inputValue(), "8");
  await page.locator("#letters").fill("7");await page.locator("#letters").press("Tab");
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
      bne.backup().savedIdentities
        .length === 1,
  );
  const savedFirst = await page.evaluate(
    () => bne.backup().savedIdentities[0],
  );
  await page.locator("#results .pin-open").nth(1).click();
  await page.locator('#name-dialog .name-insights > summary').click();
  await page.locator('#name-dialog .evidence > summary').click();
  assert.equal(await page.locator('[data-vote]').count(),0);
  assert.equal(
    await page.locator("#name-dialog #font-pair").inputValue(),
    savedFirst.fontId,
  );
  assert.equal(await page.locator("#font-pair option").count(), 60);
  if(!await page.locator("#name-dialog .name-insights").evaluate(el=>el.open)) await page.locator("#name-dialog .name-insights > summary").click();
  await page.locator("#name-dialog .identity-editor > summary").click();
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
      bne.backup().savedIdentities
        .length === 2,
  );
  const identityDownload = page.waitForEvent("download");
  await page.locator("#export-identity").click();
  const identityExport = JSON.parse(
    await readFile(await (await identityDownload).path(), "utf8"),
  );
  assert.equal(await page.locator("#collection-count").textContent(), "2");
  const savedSnapshots = await page.evaluate(
    () => bne.backup().savedIdentities,
  );
  assert.equal(identityExport.id, savedSnapshots[0].id);
  assert.deepEqual(
    savedSnapshots[1],
    savedFirst,
    "changing the preview must not change the saved identity",
  );
  await page.locator("#name-dialog [data-close]").click();
  await page.locator("#results .pin-open").first().click();
  await page.locator('#name-dialog .name-insights > summary').click();
  await page.locator('#name-dialog .evidence > summary').click();
  assert.equal(await page.locator('[data-vote]').count(),0);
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
  if(!await page.locator("#name-dialog .name-insights").evaluate(el=>el.open)) await page.locator("#name-dialog .name-insights > summary").click();
  await page.locator("#name-dialog .identity-editor > summary").click();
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
  await page.locator("#word-reading #search-from-name").waitFor();
  await page.locator("#word-reading .name-insights > summary").click();
  await page.locator("#word-reading .evidence > summary").click();
  await page.locator("#word-reading .spectrum").waitFor();
  assert.equal(
    await page.locator("#word-reading .spectrum [role=meter]").count(),
    10,
  );
  assert.match(await page.locator("#word-reading").textContent(), /clerical/);
  await page.locator("#word-reading .interpretation > summary").click();
  await page
    .locator("#association-note")
    .fill("Friendly but precise — my interpretation.");
  await page.locator('[data-interpretation="playful"]').fill("85");
  await page.locator("#save-interpretation").click();
  const originalCollectionId=await page.evaluate(()=>bne.history()[0].id);
  const fittedConfig=JSON.parse(await page.locator("#reverse-config").textContent());
  await page.locator("#search-from-name").click();
  await page.waitForFunction(()=>!document.querySelector("#load-more").hidden);
  assert.deepEqual(await page.evaluate(()=>bne.config().settings),fittedConfig.settings);
  assert.equal(await page.evaluate(()=>bne.config().checked),true);
  await page.locator('[data-tab="collections"]').click();
  await page.evaluate(id=>bne.open(id),originalCollectionId);
  assert.equal(
    await page.locator("#results").getAttribute("data-count"),
    "48",
  );
  await page.locator("#rerank-results").click();
  await page.locator("#original-results").waitFor();
  assert.equal(
    await page.locator("#results .name-open").first().textContent(),
    second,
  );
  await page.locator('[data-tab=collections]').click();
  const exported = page.waitForEvent("download");
  await page.locator("#export").click();
  const file = await exported;
  const backup = JSON.parse(await readFile(await file.path(), "utf8"));
  assert.equal(backup.collections.find(c=>c.id===originalCollectionId).items.length, 48);
  assert.deepEqual(backup.feedback, {});
  assert.equal(
    Object.values(backup.interpretations)[0].note,
    "Friendly but precise — my interpretation.",
  );
  assert.deepEqual(backup.savedIdentities, savedSnapshots);
  assert.equal(await page.evaluate(()=>bne.flush()),true);
  await page.reload();await page.waitForFunction(()=>!!window.bne);
  await page.locator('[data-tab="collections"]').click();
  assert.equal(await page.locator('#collection-select, #taste-summary, [data-vote]').count(),0);
  assert.deepEqual(await page.evaluate(()=>bne.backup().savedIdentities),savedSnapshots);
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
  const toggledName=savedSnapshots[0].name;
  await page.evaluate(name=>bne.save(name),toggledName);
  assert.equal(await page.locator('#collection-results .pin').count(),1);
  assert.equal(await page.evaluate(()=>bne.flush()),true);
  await page.reload();await page.waitForFunction(()=>!!window.bne);
  await page.locator('[data-tab="collections"]').click();
  assert.equal(await page.locator('#collection-results .pin').count(),1);
  // Restore the same snapshot through the current backup format.
  await page.evaluate(backup=>bne.importBackup(backup),backup);
  assert.equal(await page.locator('#collection-results .pin').count(),2);
  await page.evaluate(id=>bne.open(id),originalCollectionId);
  await page.locator("#load-more").click();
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
  if(!await page.locator("#tune-sound").evaluate(el=>el.open)) await page.locator("#tune-sound > summary").click();
  assert.ok(await page.locator("#letters").isVisible());
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.locator("#letters").press("Escape");
  await page.locator("#results-count").click();
  assert.equal(await page.locator('[data-cycle]').count(), 0);
  assert.equal(await page.locator('[data-look], .look-switch').count(), 0);
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 844 });
    const lefts=[];
    for(const [tab,selector] of [['explore','#generate-form'],['read','#read-form'],['collections','#collections .page-heading']]) {
      await page.locator(`.topbar [data-tab=${tab}]`).click();
      lefts.push(await page.locator(selector).evaluate(el=>el.getBoundingClientRect().left));
    }
    assert.ok(Math.max(...lefts)-Math.min(...lefts)<1,'Reverse, Saved and Explore align to the same page edge');
    await page.locator('.topbar [data-tab=explore]').click();
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert.ok(await page.locator('#results .identity-card').evaluateAll(cards => cards.every(card => {
      const frame=card.getBoundingClientRect(), band=card.querySelector('.identity-blocks').getBoundingClientRect();
      return Math.abs(band.width-frame.width)<1 && Math.abs(band.bottom-frame.bottom)<1 && Math.abs(band.height/frame.height-.27)<.005;
    })));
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
  await page.locator("#word-reading #search-from-name").waitFor();
  await page.locator("#word-reading .name-insights > summary").click();
  await page.locator("#word-reading .evidence > summary").click();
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
  await checkedPage.waitForFunction(()=>!!window.bne);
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
    casing: el.dataset.casing,
    wordmark: ["--word-size", "--tracking"].map(key => el.style.getPropertyValue(key)),
    colors: ["--canvas", "--ink", "--accent", "--support"].map(key => el.style.getPropertyValue(key)),
  }));
  const newAppearance = await appearance(compareCard);
  const collectionBefore = await checkedPage.evaluate(() => bne.backup().collections[0]);
  await compareCard.locator("[data-save-identity]").click();
  const newSaved = await checkedPage.evaluate(() => bne.backup().savedIdentities[0]);
  assert.equal(await checkedPage.locator('[data-look], .look-switch').count(),0);
  await compareCard.locator('.pin-open').click();
  assert.equal(await checkedPage.locator('#font-pair').inputValue(),newAppearance.font);
  assert.equal(await checkedPage.locator('#name-dialog [data-save-identity]').getAttribute('aria-pressed'),'true');
  await checkedPage.locator('#name-dialog [data-close]').click();
  const currentSnapshots = [newSaved];
  await checkedPage.locator("#load-more").click();
  await checkedPage.waitForFunction(() => document.querySelector("#results").dataset.count === "48" && !document.querySelector("#load-more").hidden);
  assert.deepEqual(await appearance(compareCard), newAppearance);
  await checkedPage.locator('[data-tab="collections"]').click();
  assert.equal(await checkedPage.locator('[data-look], .look-switch').count(),0);
  assert.equal(await checkedPage.locator('[data-cycle]').count(), 0);
  assert.deepEqual(await appearance(checkedPage.locator('#collection-results .pin').first()), newAppearance);
  assert.equal(await checkedPage.evaluate(()=>bne.flush()),true);
  await checkedPage.reload();await checkedPage.waitForFunction(()=>!!window.bne);
  await checkedPage.locator('[data-tab="collections"]').click();
  assert.deepEqual(await checkedPage.evaluate(() => bne.backup().savedIdentities), currentSnapshots);
  // Collections must use their own brief, even for the same word and
  // after the user selects a different mood in Explore.
  const snapshot = currentSnapshots[0];
  await checkedPage.evaluate(async({collection, snapshot}) => {
    const state = bne.backup();
    state.collections = ['calm', 'future'].map(mood => ({...collection, id:`climate-${mood}`,title:mood,
      settings:{length:collection.settings.length,seed:collection.settings.seed,moodMix:{[mood]:1}},
      items:[{name:snapshot.name,phones:snapshot.phones,source:snapshot.readingSource,identity:snapshot}]}));
    await bne.importBackup(state);
  },{collection:collectionBefore,snapshot});
  assert.equal(await checkedPage.evaluate(()=>bne.flush()),true);
  await checkedPage.reload();await checkedPage.waitForFunction(()=>!!window.bne);
  await checkedPage.locator('[data-tab="collections"]').click();
  await checkedPage.evaluate(()=>bne.open('climate-calm'));
  const calmLook=await appearance(checkedPage.locator('#results .pin').first());
  await checkedPage.evaluate(()=>bne.open('climate-future'));
  const futureLook=await appearance(checkedPage.locator('#results .pin').first());
  assert.notEqual(calmLook.font,futureLook.font);
  assert.notDeepEqual(calmLook.colors,futureLook.colors);
  await checkedPage.evaluate(()=>bne.open('climate-calm'));
  await checkedPage.locator(".composer-summary").click();
  await checkedPage.locator('[data-mood="future"]').click();
  assert.ok(await checkedPage.evaluate(()=>bne.config().settings.moodMix.future>0));
  assert.deepEqual(await appearance(checkedPage.locator('#results .pin').first()),calmLook);
  assert.deepEqual(await checkedPage.evaluate(() => bne.backup().savedIdentities),currentSnapshots);
  const beforeInvalidImport=await checkedPage.evaluate(()=>bne.backup());
  await checkedPage.locator('[data-tab="collections"]').click();
  await checkedPage.locator("#import").setInputFiles({
    name: "invalid.json",
    mimeType: "application/json",
    buffer: Buffer.from('{"version":3,"collections":"bad"}'),
  });
  await checkedPage.waitForFunction(()=>document.querySelector('#notice').textContent.includes('not a valid'));
  assert.match(
    await checkedPage.locator("#notice").textContent(),
    /not a valid/,
  );
  assert.deepEqual(await checkedPage.evaluate(()=>bne.backup()),beforeInvalidImport);
  await checkedContext.close();
  assert.deepEqual(errors, []);
  const result = {
    passed: true,
    identitySnapshotsAndVariants: true,
    singleRenderer: true,
    browseSwitchersRemoved: true,
    savedChoicesAndCurrentPresentation: true,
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
