// Render current designs on names already accepted by the live .com check.
// The filter remains enabled; availability evidence and its timestamp are preserved.
import { chromium } from 'playwright';
import { readFile, writeFile } from 'node:fs/promises';
import { impression } from '../../core/feelings.ts';
import { identityForBoard, identityWithReading } from '../../core/identity.ts';
import { emptyState } from '../src/studio-state.ts';
const evidence = JSON.parse(await readFile(process.env.REVIEW_INPUT || 'docs/v2/live-verification.json','utf8'));
const readings = process.env.REVIEW_READINGS ? JSON.parse(await readFile(process.env.REVIEW_READINGS, 'utf8')).readings : [];
const output = process.env.REVIEW_OUTPUT || 'design-review';
const imagePrefix = process.env.REVIEW_IMAGE_PREFIX || 'review';
const state = emptyState();
for (const batch of evidence.batches) {
  const previous = [];
  const items = batch.items.filter(e => !readings.length || readings.some(r => r.word === e.name)).map(entry => {
    const p = impression(entry.name, {phones:entry.phones,source:entry.source});
    const local = identityForBoard(p, previous);
    const reading = readings.find(r => r.word === entry.name);
    const identity = reading ? identityWithReading(local, reading) : local;
    previous.push(identity);
    return {...entry, identity};
  });
  state.collections.push({...batch, items});
}
const browser = await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
try {
  const context = await browser.newContext({viewport:{width:1280,height:960},serviceWorkers:'block'});
  await context.addInitScript(data => localStorage.setItem('bne.studio.v2',JSON.stringify(data)),state);
  const page=await context.newPage();
  await page.goto(process.env.BASE_URL || 'http://127.0.0.1:5189/');
  if (!await page.locator('#available').isChecked()) throw Error('Keep .com filter on');
  await page.locator('[data-tab=collections]').click();
  // Blank captions make the taste-review specimens blind to the estimated feelings.
  await page.addStyleTag({content:`.identity-caption{visibility:hidden} ${process.env.REVIEW_FULL ? '' : '#collection-results .pin:nth-child(n+9){display:none}'} .collection-toolbar,.taste-panel,.list-tools,#collection-more,footer{display:none!important}`});
  for(let i=0;i<state.collections.length;i++) {
    await page.locator('#collection-select').selectOption(state.collections[i].id, {force:true});
    await page.evaluate(()=>document.fonts.ready);
    await page.screenshot({path:`docs/v2/screenshots/${imagePrefix}-${i+1}.png`,fullPage:true});
  }
  await writeFile(`docs/v2/${output}.json`,JSON.stringify({reviewedAt:new Date().toISOString(),domainEvidenceAt:evidence.domainEvidenceAt || evidence.checkedAt,filterEnabled:true,batches:state.collections},null,2)+'\n');
} finally {await browser.close()}
