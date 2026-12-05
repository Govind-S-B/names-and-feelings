import { isolatedProfile } from './profile-test-helpers.mjs';
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' });
const base = process.env.BASE_URL || 'http://127.0.0.1:5199/';
const dir = await mkdtemp(join(tmpdir(), 'names-feelings-storage-'));
const initial = { version: 4, collections: [], savedIdentities: [], preferences: { randomOnStart: false, autoLoad: false } };
const errors = [];
async function open(seed = initial, script) {
  const context = await browser.newContext({ serviceWorkers: 'block' });
  await context.addInitScript(seed => {
    if (seed !== null) localStorage.setItem('names-and-feelings.studio.v4', JSON.stringify(seed));
  }, seed);
  if (script) await context.addInitScript(script);
  await context.route('https://**/*', route => route.abort());
  const page = await context.newPage();
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(base);
  await page.waitForFunction(() => !!window.bne);
  await isolatedProfile(page);
  return { context, page };
}
async function stored(page) {
  return page.evaluate(async () => {
    const db = await new Promise((resolve, reject) => {
      const req = indexedDB.open('names-and-feelings-studio', 1);
      req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error);
    });
    try { return await new Promise((resolve, reject) => {
      const tx = db.transaction('state', 'readonly'), req = tx.objectStore('state').get('current');
      tx.oncomplete = () => resolve(req.result); tx.onabort = () => reject(tx.error);
    }); } finally { db.close(); }
  });
}
try {
  // Fill the same browser quota that caused the reported error, without touching personal data.
  const { context, page } = await open(initial, () => {
    try { for (let i = 0; i < 12; i++) localStorage.setItem(`quota-fixture-${i}`, 'x'.repeat(1024 * 1024)); }
    catch (error) { window.quotaFailure = error.name; }
  });
  assert.equal(await page.evaluate(() => window.quotaFailure), 'QuotaExceededError');
  assert.equal(await page.evaluate(() => localStorage.getItem('names-and-feelings.studio.v4')), null, 'current state source removed only after IndexedDB transfer');
  assert.equal(await page.evaluate(() => !!localStorage.getItem('quota-fixture-0')), true, 'unrelated browser data is untouched');
  await page.evaluate(() => bne.explore({ settings: { moodMix: { calm: .8, regal: .4 }, length: 7, seed: 102 }, checked: false }));
  await page.waitForFunction(() => !bne.status().busy && bne.history()[0]?.items.length === 24);
  await page.evaluate(async () => { await bne.save(bne.history()[0].items[0].name); bne.savePreset('Current complete setup'); await bne.flush(); });
  let saved = await stored(page);
  assert.equal(saved.savedIdentities.length, 0); assert.equal(await page.evaluate(()=>bne.library().cards.filter(row=>row.saved).length),1); assert.equal(saved.presets.length, 1); assert.equal(saved.collections.length, 1);
  assert.equal(await page.locator('#notice').isVisible(), false);
  await page.reload(); await page.waitForFunction(() => !!window.bne);
  assert.deepEqual(await page.evaluate(() => bne.backup()), saved, 'current saved names, complete preset and history survive reload despite full localStorage');

  const bytes = await page.evaluate(async () => {
    const data = bne.backup();
    for (let c = 0; c < 14; c++) data.collections.push({ id: `bulk-${c}`, title: `Current history ${c}`, createdAt: Date.now(), page: 0, checked: false,
      items: Array.from({ length: 4000 }, (_, i) => ({ name: `Name${c}item${i}`, source: 's'.repeat(160) })) });
    await bne.importBackup(data); await bne.flush();
    return JSON.stringify(bne.backup()).length;
  });
  assert.ok(bytes > 10_000_000, 'fixture exceeds both localStorage quota and former import size limit');
  assert.equal((await stored(page)).collections.length, 15);
  await page.locator('[data-tab=collections]').click();
  const downloading = page.waitForEvent('download'); await page.locator('#export').click();
  const download = await downloading, backupPath = join(dir, 'current-backup.json'); await download.saveAs(backupPath);
  const exported = JSON.parse(await readFile(backupPath, 'utf8'));
  assert.equal(exported.version, 4);
  const imported = await open();
  await imported.page.locator('[data-tab=collections]').click(); await imported.page.locator('#import').setInputFiles(backupPath);
  await imported.page.waitForFunction(() => document.querySelector('#notice').textContent.startsWith('Browser backup imported.'));
  await imported.page.evaluate(() => bne.flush());
  const restored = await stored(imported.page);
  assert.deepEqual(restored, exported, 'current-version export imports without lost config, history or saved names');
  await imported.page.reload(); await imported.page.waitForFunction(() => !!window.bne);
  assert.equal(await imported.page.evaluate(() => bne.history().length), 15);

  // An aborted IndexedDB write must retain the durable prior record and reject the import.
  const before = await page.evaluate(() => bne.backup());
  const failure = await page.evaluate(async () => {
    const original = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...args) { const result = original.apply(this, args); this.transaction.abort(); return result; };
    try {
      const data = bne.backup(); data.presets.push({ ...data.presets[0], id: 'failed-import', name: 'Must not persist' });
      try { await bne.importBackup(data); return false; } catch { return true; }
    } finally { IDBObjectStore.prototype.put = original; }
  });
  assert.equal(failure, true); assert.deepEqual(await page.evaluate(() => bne.backup()), before); assert.deepEqual(await stored(page), before);
  await page.evaluate(async () => { bne.preferences({autoLoad:true}); await bne.flush(); });
  assert.equal((await stored(page)).preferences.autoLoad, true, 'saving recovers after a failed transaction');
  await context.close(); await imported.context.close();

  const race = await open();
  await race.page.evaluate(async () => { bne.configure({settings:{moodMix:{regal:1},length:7,seed:10},checked:false}); await bne.flush(); });
  const concurrent = await race.page.evaluate(async () => {
    const original = IDBObjectStore.prototype.put;
    let writes = 0;
    IDBObjectStore.prototype.put = function(value, key) {
      const req = original.call(this, value, key);
      if (key === 'current' && value.presets?.some(p=>p.id==='concurrent-import') && ++writes === 1)
        queueMicrotask(()=>{ bne.configure({settings:{moodMix:{nordic:1},length:8,seed:999},checked:false}); bne.savePreset('During import'); });
      return req;
    };
    try {
      const data=bne.backup(); data.presets=[{id:'concurrent-import',name:'Imported setup',config:bne.config()}];
      await bne.importBackup(data); await bne.flush(); return {writes,state:bne.backup()};
    } finally { IDBObjectStore.prototype.put=original; }
  });
  assert.ok(concurrent.writes>=2); assert.equal(concurrent.state.draft.settings.seed,999);
  assert.deepEqual(concurrent.state.presets.map(p=>p.name).sort(),['During import','Imported setup']);
  assert.deepEqual(await stored(race.page),concurrent.state,'an edit and preset created during import are preserved durably');
  const retried = await race.page.evaluate(async () => {
    const original = IDBObjectStore.prototype.put; let writes = 0;
    IDBObjectStore.prototype.put = function(value,key) {
      const req=original.call(this,value,key);
      if(key==='current' && value.presets?.some(p=>p.id==='aborted-retry')) {
        writes++;
        if(writes===1) queueMicrotask(()=>bne.configure({settings:{moodMix:{island:1},length:6,seed:1000},checked:false}));
        if(writes===2) this.transaction.abort();
      }
      return req;
    };
    let rejected=false;
    try {
      const data=bne.backup(); data.presets.push({id:'aborted-retry',name:'Must roll back',config:bne.config()});
      try { await bne.importBackup(data); } catch { rejected=true; }
      return {rejected,writes,state:bne.backup()};
    } finally { IDBObjectStore.prototype.put=original; }
  });
  assert.equal(retried.rejected,true); assert.equal(retried.writes,2); assert.equal(retried.state.draft.settings.seed,1000);
  assert.equal(retried.state.presets.some(p=>p.id==='aborted-retry'),false);
  assert.deepEqual(await stored(race.page),retried.state,'a failed retry restores current pre-import work after a provisional commit');
  await race.context.close();

  // Invalid/old local data is not converted, erased or allowed to disable new saves.
  const invalid = await open({ version: 2, impossible: true });
  assert.equal(await invalid.page.evaluate(() => JSON.parse(localStorage.getItem('names-and-feelings.studio.v4')).version), 2);
  await invalid.page.evaluate(async () => { bne.preferences({randomOnStart:false}); await bne.flush(); });
  assert.equal((await stored(invalid.page)).version, 4);
  assert.equal(await invalid.page.evaluate(async () => { try { await bne.importBackup({version:2}); return false; } catch { return true; } }), true);
  await invalid.context.close();

  const failedTransfer = await open(initial, () => {
    window.originalPut = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...args) { const result = window.originalPut.apply(this, args); this.transaction.abort(); return result; };
  });
  assert.ok(await failedTransfer.page.evaluate(() => localStorage.getItem('names-and-feelings.studio.v4')), 'aborted transfer retains its original source');
  assert.deepEqual(await failedTransfer.page.evaluate(() => bne.backup()), initial, 'failed transfer still exposes current saved work');
  await failedTransfer.page.evaluate(async () => { IDBObjectStore.prototype.put = window.originalPut; bne.preferences({autoLoad:true}); await bne.flush(); });
  assert.equal((await stored(failedTransfer.page)).preferences.autoLoad, true);
  await failedTransfer.context.close();

  const unavailable = await open(initial, () => {
    IDBFactory.prototype.open = function () { throw new DOMException('Storage blocked', 'SecurityError'); };
  });
  assert.match(await unavailable.page.locator('#notice').innerText(), /storage is unavailable/);
  assert.deepEqual(await unavailable.page.evaluate(() => bne.backup()), initial, 'blocked database still loads available current saved data');
  assert.ok(await unavailable.page.evaluate(() => localStorage.getItem('names-and-feelings.studio.v4')), 'unavailable IndexedDB must not delete the source');
  await unavailable.context.close();
  assert.deepEqual(errors, []);
  console.log({quotaReproduced:true,currentFormatTransfer:true,largeBackupBytes:bytes,currentImportExport:true,reload:true,failedTransactionPreservesState:true,concurrentImportEditPreserved:true,failedRetryRolledBack:true,saveRecovers:true,oldFormatRejected:true,unavailableStorageReported:true,pageErrors:errors});
} finally { await browser.close(); await rm(dir, {recursive:true,force:true}); }
