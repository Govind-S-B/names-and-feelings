import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
const base=process.env.BASE_URL || 'http://127.0.0.1:5198/';
const initial={version:4,collections:[],savedIdentities:[],preferences:{autoLoad:false,randomOnStart:false}};
const errors=[];
async function open(seed=initial){
  const context=await browser.newContext({serviceWorkers:'block'});
  await context.addInitScript(seed=>{
    if(!localStorage.getItem('fixture-initialized')) {
      localStorage.setItem('names-and-feelings.studio.v4',JSON.stringify(seed));
      localStorage.setItem('fixture-initialized','yes');
    }
  },seed);
  await context.route('https://**/*',r=>r.abort());
  const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
  await page.goto(base);await page.waitForFunction(()=>!!window.bne);
  return {context,page};
}
const settings=async page=>page.locator('.topbar [data-tab=settings]').click();
const confirmReset=async page=>{page.once('dialog',dialog=>dialog.accept());await page.locator('#reset-data').click();};
try {
  const {context,page}=await open();
  await page.evaluate(async()=>{
    bne.savePreset('Keep before confirmation');await bne.flush();
    localStorage.setItem('bne.settings.v1','obsolete');sessionStorage.setItem('bne.old','obsolete');
    localStorage.setItem('names-and-feelings.studio.v3','obsolete');localStorage.setItem('unrelated.preference','keep');
    await new Promise((resolve,reject)=>{const request=indexedDB.open('names-and-feelings-domains',1);request.onupgradeneeded=()=>request.result.createObjectStore('fixture');request.onsuccess=()=>{request.result.close();resolve();};request.onerror=()=>reject(request.error);});
    await new Promise((resolve,reject)=>{const request=indexedDB.open('unrelated-app',1);request.onupgradeneeded=()=>request.result.createObjectStore('fixture');request.onsuccess=()=>{request.result.close();resolve();};request.onerror=()=>reject(request.error);});
    for(const name of ['naf-shell-fixture','naf-assets-fixture','bne-shell-fixture','unrelated-cache'])await caches.open(name);
  });
  await settings(page);page.once('dialog',dialog=>dialog.dismiss());await page.locator('#reset-data').click();
  assert.equal(await page.evaluate(()=>bne.presets().length),1,'cancel leaves data intact');
  const second=await context.newPage();await second.goto(base);await second.waitForFunction(()=>!!window.bne);
  const loaded=page.waitForEvent('load');await confirmReset(page);await loaded;await page.waitForFunction(()=>!!window.bne);
  assert.equal(await page.evaluate(()=>bne.presets().length),0);assert.equal(await page.evaluate(()=>bne.history().length),0);
  const remaining=await page.evaluate(async()=>({keys:Object.keys(localStorage),session:Object.keys(sessionStorage),dbs:(await indexedDB.databases()).map(x=>x.name),cache:await caches.keys()}));
  assert.ok(remaining.keys.includes('unrelated.preference'));assert.ok(remaining.dbs.includes('unrelated-app'));assert.ok(remaining.cache.includes('unrelated-cache'));
  assert.equal(remaining.keys.some(k=>/studio\.v[34]$/.test(k)),false);assert.equal(remaining.session.includes('bne.old'),true);
  assert.equal(remaining.dbs.includes('names-and-feelings-domains'),false);assert.equal(remaining.cache.some(k=>k.startsWith('naf-')),false);assert.ok(remaining.cache.includes('bne-shell-fixture'));
  await second.locator('.storage-reset-banner').waitFor();
  const stale=await second.evaluate(async()=>{
    try {bne.savePreset('Stale must not return');await bne.flush();return false;}catch{return true;}
  });
  assert.equal(stale,true,'a stale tab cannot commit after another tab reset');
  await page.evaluate(async()=>{bne.preferences({randomOnStart:false});bne.savePreset('New schema works');await bne.flush();});await page.reload();await page.waitForFunction(()=>!!window.bne);
  assert.deepEqual(await page.evaluate(()=>bne.presets().map(p=>p.name)),['New schema works']);
  await context.close();

  const invalid=await open({version:3,collections:[],savedIdentities:[],feedback:{},interpretations:{}});
  await settings(invalid.page);assert.equal(await invalid.page.locator('#reset-data').isVisible(),true);
  const invalidLoaded=invalid.page.waitForEvent('load');await confirmReset(invalid.page);await invalidLoaded;await invalid.page.waitForFunction(()=>!!window.bne);
  assert.equal(await invalid.page.evaluate(()=>bne.backup().version),4);assert.equal(await invalid.page.evaluate(()=>bne.history().length),0);
  await invalid.context.close();

  const blocked=await open();
  await blocked.page.evaluate(async()=>{
    window.blocker=await new Promise((resolve,reject)=>{const request=indexedDB.open('names-and-feelings-domains',1);request.onupgradeneeded=()=>request.result.createObjectStore('fixture');request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);});
  });
  await settings(blocked.page);await confirmReset(blocked.page);
  await blocked.page.waitForFunction(()=>document.querySelector('#reset-status').textContent.includes('Close other'));
  assert.equal(await blocked.page.locator('#reset-data').isEnabled(),true,'blocked deletion gives an honest retry');
  await blocked.page.evaluate(()=>window.blocker.close());const unblockedLoad=blocked.page.waitForEvent('load');await confirmReset(blocked.page);await unblockedLoad;await blocked.page.waitForFunction(()=>!!window.bne);
  assert.equal(await blocked.page.evaluate(()=>bne.history().length),0);await blocked.context.close();
  assert.deepEqual(errors,[]);
  console.log({confirmCancel:true,ownedDataRemoved:true,unrelatedDataPreserved:true,crossTabStaleWriteBlocked:true,newDataSaves:true,oldSchemaReset:true,blockedDeleteRetry:true,pageErrors:errors});
}finally{await browser.close();}
