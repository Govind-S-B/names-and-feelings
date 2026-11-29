import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { readFile,writeFile } from 'node:fs/promises';
const base=process.env.BASE_URL || 'http://127.0.0.1:5188/';
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
const evidence=JSON.parse(await readFile('docs/v2/word-design-review.json','utf8'));
const batch=structuredClone(evidence.batches[0]);
const readings=batch.items.map(e=>e.identity.reading);
for(const e of batch.items) delete e.identity.reading;
const saved=structuredClone(batch.items[0].identity);
const state={version:2,collections:[batch],savedIdentities:[saved],feedback:{},interpretations:{}};
// Use the production state constructor shape from an existing verified fixture.
const {emptyState}=await import('../src/studio-state.ts');
const initial={...emptyState(),...state};
const context=await browser.newContext({viewport:{width:1280,height:900},serviceWorkers:'block'});
await context.addInitScript(s=>localStorage.setItem('bne.studio.v2',JSON.stringify(s)),initial);
let calls=0,release,requested=[], fail=false;
await context.route('**/api/word-readings',async route=>{
 if(route.request().method()==='GET') return route.fulfill({json:{available:true}});
 calls++; const data=route.request().postDataJSON();requested=data.words;
 if(fail)return route.fulfill({status:502,json:{error:'The reading is unavailable. Your identities are unchanged.'}});
 await new Promise(r=>release=r);
 await route.fulfill({json:{readings:requested.map(w=>readings.find(r=>r.word===w.word)),missing:0}});
});
const page=await context.newPage(),errors=[];
page.on('pageerror',e=>errors.push(e.message));
try{
 await page.goto(base);
 assert.ok(await page.locator('#available').isChecked());
 await page.locator('[data-tab=collections]').click();
 await page.locator('#collection-select').selectOption(batch.id);
 await page.locator('#refine-collection').waitFor();
 // Manual variant is excluded from both the request and application.
 await page.locator('#collection-results .pin').nth(1).locator('[data-cycle=font]').click();
 const manual=await page.locator('#collection-results .pin').nth(1).locator('.identity-card').getAttribute('data-font');
 await page.locator('#refine-collection').click();
 await page.waitForFunction(()=>document.querySelector('#refinement-status').textContent.includes('Reading'));
 while(!release)await new Promise(r=>setTimeout(r,5));
 assert.equal(requested.length,4);
 assert.ok(!requested.some(w=>w.word===batch.items[0].name || w.word===batch.items[1].name));
 // A save made while inference is running must also be protected.
 await page.locator('#collection-results .pin').nth(2).locator('[data-save-identity]').click();
 release();
 await page.waitForFunction(()=>document.querySelector('#refinement-status').textContent.startsWith('3 identities refined'));
 const after=await page.evaluate(()=>JSON.parse(localStorage.getItem('bne.studio.v2')));
 assert.deepEqual(after.savedIdentities.find(i=>i.id===saved.id),saved);
 assert.equal(after.collections[0].items[2].identity.reading,undefined);
 assert.equal(after.collections[0].items[3].identity.reading.word,batch.items[3].name);
 assert.equal(await page.locator('#collection-results .pin').nth(1).locator('.identity-card').getAttribute('data-font'),manual);
 // Detail changes retain the reading and the independent component.
 await page.locator('#collection-results .pin').nth(3).locator('.pin-open').click();
 const beforePalette=await page.locator('#detail-palette .identity-card').getAttribute('style');
 await page.locator('#font-pair').selectOption('precise');
 const afterFont=await page.locator('#detail-palette .identity-card').getAttribute('style');
 const colors=s=>s.slice(s.indexOf('--canvas:'));
 assert.equal(colors(afterFont),colors(beforePalette));
 await page.locator('#another-palette').click();
 assert.equal(await page.locator('#font-pair').inputValue(),'precise');
 await page.locator('#detail-palette [data-save-identity]').click();
 const savedVariant=await page.evaluate(()=>JSON.parse(localStorage.getItem('bne.studio.v2')).savedIdentities[0]);
 assert.equal(savedVariant.reading.word,batch.items[3].name);
 await page.locator('#name-dialog [data-close]').click();
 await page.reload();
 await page.locator('[data-tab=collections]').click();
 await page.locator('#collection-select').selectOption(batch.id);
 // Failed inference leaves all snapshots exactly intact.
 fail=true;
 const preFailure=await page.evaluate(()=>localStorage.getItem('bne.studio.v2'));
 await page.locator('#refine-collection').click();
 await page.waitForFunction(()=>document.querySelector('#refinement-status').textContent.includes('unavailable'));
 assert.equal(await page.evaluate(()=>localStorage.getItem('bne.studio.v2')),preFailure);
 assert.equal(calls,2);
 assert.deepEqual(errors,[]);
 await writeFile('docs/v2/word-reading-verification.json',JSON.stringify({checkedAt:new Date().toISOString(),passed:true,filterEnabled:true,model:'fixture; no model calls',checks:['saved and in-flight-saved snapshots protected','manual font choice protected','per-word readings persisted','detail font and palette independent','reading retained on saved variant','failure preserves state'],errors},null,2)+'\n');
 console.log('Word-reading browser checks passed.');
}finally{await browser.close();}
