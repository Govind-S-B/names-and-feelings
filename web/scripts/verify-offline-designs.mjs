import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { FONT_PAIRS, identityFor, cycleIdentity } from '../../core/identity.ts';
import { generatedImpression } from '../../core/feelings.ts';
import { generate } from '../../core/generator.ts';
import { readConfig, visualMixForSettings } from '../../core/workbench.ts';
const base=process.env.BASE_URL || 'http://127.0.0.1:5188/';
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
const config=readConfig({settings:{moodMix:{calm:.8,playful:.4},seed:42,length:7},checked:false});
const items=generate(config.settings,4).map(name=>{
  const p=generatedImpression(name);
  return {name,phones:p.phones,source:p.source,identity:identityFor(p,0,p.feelings,undefined,visualMixForSettings(config.settings))};
});
const batch={id:'offline-board',title:'Calm + Playful',createdAt:1,items,settings:config.settings,page:1,count:24,checked:false};
const saved=cycleIdentity(items[0].identity,'font');
const initial={version:4,collections:[batch],savedIdentities:[saved],preferences:{autoLoad:false,randomOnStart:false}};
const context=await browser.newContext({viewport:{width:1280,height:900},serviceWorkers:'block'});
await context.addInitScript(s=>{if(!localStorage.getItem('names-and-feelings.studio.v4'))localStorage.setItem('names-and-feelings.studio.v4',JSON.stringify(s));},initial);
const testProfile=await (await fetch(new URL('api/profiles',base),{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:'Offline test '+Date.now()})})).json();
await context.addInitScript(id=>localStorage.setItem('names-and-feelings.active-profile',id),testProfile.id);
const page=await context.newPage(), errors=[], apiRequests=[], externalRequests=[];
page.on('pageerror',e=>errors.push(e.message));
page.on('request',r=>{const url=new URL(r.url());if(url.pathname.startsWith('/api/'))apiRequests.push(url.pathname);if(url.origin!==new URL(base).origin)externalRequests.push(r.url());});
try {
 await page.goto(base);
  await page.waitForFunction(()=>!!window.bne);

 assert.ok(await page.locator('#config-checked').isChecked());
 assert.equal(await page.locator('#refine-results, #refine-collection').count(),0);
 // Load local font assets first, then disable networking completely.
 await page.evaluate(async fonts=>{for(const f of fonts)await document.fonts.load(`${f.weight} 24px "${f.display}"`);await document.fonts.ready;},FONT_PAIRS);
 await context.setOffline(true);
 await page.evaluate(id=>bne.open(id),batch.id);
 assert.equal(await page.locator('[data-cycle]').count(),0);
 await page.locator('#results .pin').first().hover();
 await page.locator('#results .pin').first().locator('[data-save-identity]').click();await page.evaluate(()=>bne.flush());
 const afterCycle=await page.evaluate(()=>bne.library().cards.filter(row=>row.saved).map(row=>row.card));
 assert.deepEqual(afterCycle,[saved], 'Offline saves fail visibly without altering the existing profile');
 assert.match(await page.locator('#notice').innerText(),/storage is unavailable/);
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
 assert.equal(await page.locator('#font-pair').isVisible(),true);
 assert.equal(await page.locator('.contrast-report, .interpretation, #font-search').count(),0);
 await page.locator('#font-pair').selectOption('precise');
 assert.equal((await page.locator('#detail-palette .identity-card').getAttribute('style')).split('--canvas:')[1],palette.split('--canvas:')[1]);
 await page.locator('[data-select-palette][aria-pressed=false]').first().click();
 assert.equal(await page.locator('#font-pair').inputValue(),'precise');
 await page.locator('#detail-palette [data-save-identity]').click();await page.evaluate(()=>bne.flush());
 const stored=await page.evaluate(()=>bne.library().cards.filter(row=>row.saved).map(row=>row.card));
 assert.equal(stored.some(i=>i.name==='Moppura'),false,'A failed offline write must not appear saved');
 assert.deepEqual(stored.find(i=>i.id===saved.id),saved);
 await context.setOffline(false);
 await page.locator('#detail-palette [data-save-identity]').click();await page.evaluate(()=>bne.flush());
 const onlineStored=await page.evaluate(()=>bne.library().cards.filter(row=>row.saved).map(row=>row.card));
 assert.ok(onlineStored.some(i=>i.name==='Moppura'&&!i.reading));
 assert.equal(await page.evaluate(()=>bne.flush()),true);
  await page.reload();await page.waitForFunction(()=>!!window.bne);
 assert.deepEqual(await page.evaluate(()=>bne.library().cards.filter(row=>row.saved).map(row=>row.card)),onlineStored);
 assert.ok(apiRequests.every(path=>path.startsWith('/api/profiles')));assert.deepEqual(externalRequests,[]);assert.deepEqual(errors,[]);
 await writeFile('docs/v2/offline-verification.json',JSON.stringify({checkedAt:new Date().toISOString(),passed:true,filterEnabled:true,networkDisabledDuringReadingAndEditing:true,savedChoicesUseCurrentLayout:true,detailControls:true,apiRequests,externalRequests,errors},null,2)+'\n');
 console.log('Offline reading/editing, explicit offline-save failure, and SQLite persistence after reconnect passed.');
} finally {await browser.close();}
