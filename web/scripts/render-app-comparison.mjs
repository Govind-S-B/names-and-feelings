import { chromium } from 'playwright';
import { readFile, writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { impression } from '../../core/feelings.ts';
import { identityFor, FONT_PAIRS } from '../../core/identity.ts';
const evidence = JSON.parse(await readFile('docs/v2/live-verification.json', 'utf8'));
const batches = evidence.batches.map(batch => ({...batch, items: batch.items.map(item => ({...item,
  identity: identityFor(impression(item.name, {phones:item.phones,source:item.source}),0,undefined,undefined,batch.settings?.feelingTarget)}))}));
const browser = await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
try {
  const context = await browser.newContext({viewport:{width:1280,height:900},serviceWorkers:'block'});
  await context.addInitScript(state => localStorage.setItem('bne.studio.v2',JSON.stringify(state)),
    {version:2,collections:batches,feedback:{},interpretations:{},savedIdentities:[]});
  const page = await context.newPage();
  await page.goto(process.env.BASE_URL || 'http://127.0.0.1:5188/');
  await page.evaluate(async fonts => {await Promise.all(fonts.map(f=>document.fonts.load(`${f.weight} 24px "${f.display}"`)));}, FONT_PAIRS);
  await page.locator('[data-tab=collections]').click();
  for (const [n,batch] of batches.entries()) {
    await page.locator('#collection-select').selectOption(batch.id);
    for(const mode of ['new','original']) {
      await page.locator(`#collection-look [data-look=${mode}]`).click();
      await page.evaluate(()=>document.fonts.ready);
      assert.deepEqual(await page.locator('#collection-results .name-open').allTextContents(),batch.items.map(i=>i.name));
      await page.screenshot({path:`docs/v2/screenshots/app-look-${n+1}-${mode}.png`,fullPage:true});
    }
  }
  await page.locator('#collection-select').selectOption(batches[0].id);
  await page.locator('#collection-look [data-look=new]').click();
  await page.setViewportSize({width:390,height:844});
  await page.screenshot({path:'docs/v2/screenshots/app-look-mobile.png'});
  await writeFile('docs/v2/app-look-review.json',JSON.stringify({renderedAt:new Date().toISOString(),
    domainEvidenceCheckedAt:evidence.checkedAt,source:'Fresh live .com batches, re-rendered after final matcher changes. No new domain assertions.',batches},null,2)+'\n');
} finally {await browser.close();}
