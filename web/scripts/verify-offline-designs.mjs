import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { FONT_PAIRS } from '../../core/identity.ts';
const base=process.env.BASE_URL || 'http://127.0.0.1:5188/';
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
const evidence=JSON.parse(await readFile('docs/v2/word-design-review.json','utf8'));
const batch=structuredClone(evidence.batches[0]), saved=structuredClone(batch.items[0].identity);
const initial={version:2,collections:[batch],savedIdentities:[saved],feedback:{},interpretations:{}};
const context=await browser.newContext({viewport:{width:1280,height:900},serviceWorkers:'block'});
await context.addInitScript(s=>{if(!localStorage.getItem('bne.studio.v2'))localStorage.setItem('bne.studio.v2',JSON.stringify(s));},initial);
const page=await context.newPage(), errors=[], apiRequests=[], externalRequests=[];
page.on('pageerror',e=>errors.push(e.message));
page.on('request',r=>{const url=new URL(r.url());if(url.pathname.startsWith('/api/'))apiRequests.push(url.pathname);if(url.origin!==new URL(base).origin)externalRequests.push(r.url());});
try {
 await page.goto(base);
 assert.ok(await page.locator('#available').isChecked());
 assert.equal(await page.locator('#refine-results, #refine-collection').count(),0);
 // Load local font assets first, then disable networking completely.
 await page.evaluate(async fonts=>{for(const f of fonts)await document.fonts.load(`${f.weight} 24px "${f.display}"`);await document.fonts.ready;},FONT_PAIRS);
 await context.setOffline(true);
 await page.locator('[data-tab=collections]').click();
 await page.locator('#collection-select').selectOption(batch.id);
 await page.locator('#collection-look [data-look=new]').click();
 assert.equal(await page.locator('[data-cycle]').count(),0);
 await page.locator('#collection-results .pin').first().locator('[data-save-identity]').click();
 const afterCycle=await page.evaluate(()=>JSON.parse(localStorage.getItem('bne.studio.v2')));
 assert.deepEqual(afterCycle.savedIdentities.find(i=>i.id===saved.id),saved);
 assert.ok(afterCycle.savedIdentities.some(i=>i.id!==saved.id && i.name===saved.name && i.designVersion===5));
 await page.locator('[data-tab=read]').click();
 await page.locator('#read-form details').evaluate(e=>e.open=true);
 await page.locator('#reading-mode').selectOption('phones');
 const results=[];
 for(const [word,phones] of [['Clangar','K L AE NG G ER'],['Moppura','M OW P UW R AA']]) {
   await page.locator('#read-word').fill(word);
   await page.locator('#reading-value').fill(phones);
   await page.locator('#read-form button[type=submit]').click();
   await page.locator('#detail-title').filter({hasText:word}).waitFor();
   const card=page.locator('#detail-palette .identity-card');
   results.push({word,font:await card.getAttribute('data-font'),style:await card.getAttribute('style')});
 }
 assert.notEqual(results[0].font,results[1].font);
 assert.notEqual(results[0].style.split('--canvas:')[1],results[1].style.split('--canvas:')[1]);
 const palette=await page.locator('#detail-palette .identity-card').getAttribute('style');
 await page.locator('#font-pair').selectOption('precise');
 assert.equal((await page.locator('#detail-palette .identity-card').getAttribute('style')).split('--canvas:')[1],palette.split('--canvas:')[1]);
 await page.locator('#another-palette').click();
 assert.equal(await page.locator('#font-pair').inputValue(),'precise');
 await page.locator('#detail-palette [data-save-identity]').click();
 const stored=await page.evaluate(()=>JSON.parse(localStorage.getItem('bne.studio.v2')).savedIdentities);
 assert.ok(stored.some(i=>i.name==='Moppura' && !i.reading));
 assert.deepEqual(stored.find(i=>i.id===saved.id),saved);
 await context.setOffline(false);
 await page.reload();
 assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('bne.studio.v2')).savedIdentities),stored);
 assert.deepEqual(apiRequests,[]);assert.deepEqual(externalRequests,[]);assert.deepEqual(errors,[]);
 await writeFile('docs/v2/offline-verification.json',JSON.stringify({checkedAt:new Date().toISOString(),passed:true,filterEnabled:true,networkDisabledDuringReadingAndEditing:true,legacySnapshotsPreserved:true,detailControlsAndGlobalComparison:true,apiRequests,externalRequests,errors},null,2)+'\n');
 console.log('Offline word reading, independent choices, legacy snapshots and persistence passed.');
} finally {await browser.close();}
