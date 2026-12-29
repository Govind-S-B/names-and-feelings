import { assertDataWritable, onDataReset } from './studio-reset';
import { emptyState, readState, trimHistory, type StudioState } from './studio-state';

export const CURRENT_STORAGE_KEY = 'names-and-feelings.studio.v4';
const DATABASE = 'names-and-feelings-studio';
let database: Promise<IDBDatabase> | undefined;
let connected: IDBDatabase | undefined;
function openDatabase(): Promise<IDBDatabase> {
  if (!database) database = new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 1);
    let blocked = false;
    request.onupgradeneeded = () => request.result.createObjectStore('state');
    request.onerror = () => reject(request.error);
    request.onblocked = () => { blocked = true; reject(new Error('Close other app tabs, then try saving again.')); };
    request.onsuccess = () => {
      const db = request.result;
      if (blocked) { db.close(); return; }
      connected = db;
      db.onversionchange = () => { db.close(); connected = undefined; database = undefined; };
      resolve(db);
    };
  }).catch(error => { database = undefined; throw error; });
  return database;
}
async function readRecord(): Promise<unknown> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction('state', 'readonly');
    const request = transaction.objectStore('state').get('current');
    transaction.oncomplete = () => resolve(request.result);
    transaction.onabort = () => reject(transaction.error ?? request.error);
    transaction.onerror = () => {};
  });
}
async function commit(state: StudioState, recovery?: unknown): Promise<void> {
  assertDataWritable();
  const db = connected ?? await openDatabase();
  assertDataWritable();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction('state', 'readwrite');
    const store = transaction.objectStore('state');
    if (recovery !== undefined) store.put(recovery, `unreadable-${Date.now()}`);
    store.put(state, 'current');
    transaction.oncomplete = () => resolve();
    transaction.onabort = () => reject(transaction.error ?? new Error('The save was interrupted.'));
    transaction.onerror = () => {};
  });
}

/** Only the current format is accepted. Changing storage does not change its schema. */
export async function loadStudioState(): Promise<{ state: StudioState; warning?: string }> {
  assertDataWritable();
  let stored: unknown;
  try { stored = await readRecord(); }
  catch (error) {
    // A blocked database must not prevent recovering the current library still in localStorage.
    try {
      const raw = localStorage.getItem(CURRENT_STORAGE_KEY);
      if (raw) return { state: readState(JSON.parse(raw)), warning: 'Browser storage is unavailable. Existing history was loaded for this session. Allow browser storage to keep new searches.' };
    } catch { /* Keep inaccessible or invalid source data untouched. */ }
    throw error;
  }
  if (stored !== undefined) {
    try { return { state: readState(stored) }; }
    catch {
      const state = emptyState();
      await commit(state, stored);
      return { state, warning: 'Unreadable saved data was kept separately. New work can still be saved.' };
    }
  }
  let raw: string | null;
  try { raw = localStorage.getItem(CURRENT_STORAGE_KEY); }
  catch { return { state: emptyState() }; }
  if (!raw) return { state: emptyState() };
  let state: StudioState;
  try { state = readState(JSON.parse(raw)); }
  catch { return { state: emptyState(), warning: 'Unreadable saved data was left untouched. New work can still be saved.' }; }
  try { await commit(state); }
  catch { return { state, warning: 'Existing history was loaded, but new searches cannot be kept until browser storage is available.' }; }
  // Leave the source intact until the IndexedDB transaction has actually committed.
  try { localStorage.removeItem(CURRENT_STORAGE_KEY); } catch { /* IndexedDB already holds the complete library. */ }
  return { state };
}

let pending: { state: StudioState; resolve: (() => void)[]; reject: ((error: unknown) => void)[] } | undefined;
let draining = false;
let latestSave: Promise<void> = Promise.resolve();
/** Coalesce snapshots while a write is running; callers wait for their data or a newer snapshot. */
export function saveStudioState(state: StudioState): Promise<void> {
  try { assertDataWritable(); } catch(error) { latestSave=Promise.reject(error); return latestSave; }
  trimHistory(state);
  // On an idle, open connection drain() reaches IDBObjectStore.put before
  // returning to the caller. IndexedDB takes a synchronous clone there.
  // Only work that must wait needs its own copy of the current snapshot.
  const snapshot = connected && !draining ? state : structuredClone(state);
  latestSave = new Promise<void>((resolve, reject) => {
    if (pending) { pending.state = snapshot; pending.resolve.push(resolve); pending.reject.push(reject); }
    else pending = { state: snapshot, resolve: [resolve], reject: [reject] };
    void drain();
  });
  return latestSave;
}
async function drain() {
  if (draining) return;
  draining = true;
  try {
    while (pending) {
      const write = pending;
      pending = undefined;
      try { await commit(write.state); write.resolve.forEach(resolve => resolve()); }
      catch (error) { write.reject.forEach(reject => reject(error)); }
    }
  } finally { draining = false; }
}
export const flushStudioState = () => latestSave;

export async function closeStudioStorage() {
  // Let queued transactions settle before deletion, even if the last save failed.
  await latestSave.catch(()=>{});
  const open=database;database=undefined;connected=undefined;
  if(open) (await open.catch(()=>undefined))?.close();
}
onDataReset(()=>void closeStudioStorage());
