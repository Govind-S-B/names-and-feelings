const RESET_KEY = 'names-and-feelings.reset';
const RESET_CHANNEL = 'names-and-feelings-reset';
const APP_DATABASES = ['names-and-feelings-studio', 'brand-name-explorer'];
type ResetStamp = { id: string; pending: boolean };
const stamp = (): ResetStamp | undefined => {
  try { const value=localStorage.getItem(RESET_KEY); return value?JSON.parse(value):undefined; }
  catch { return undefined; }
};
const openedStamp=stamp()?.id;
let suspended=stamp()?.pending ?? false;
const listeners=new Set<()=>void>();
const channel=typeof BroadcastChannel==='undefined'?undefined:new BroadcastChannel(RESET_CHANNEL);
function suspend() {
  if(suspended)return;
  suspended=true;
  for(const listener of listeners) listener();
}
channel?.addEventListener('message',event=>{if(event.data==='reset')suspend();});
window.addEventListener('storage',event=>{if(event.key===RESET_KEY && stamp()?.id!==openedStamp)suspend();});
export const isDataResetPending=()=>suspended;
export function onDataReset(listener:()=>void) {listeners.add(listener);}
export function assertDataWritable() {
  if(suspended || stamp()?.id!==openedStamp) {
    suspend();
    throw new Error('App data was reset in another tab. Reload before making changes.');
  }
}
function deleteDatabase(name:string) {
  return new Promise<void>((resolve,reject)=>{
    const request=indexedDB.deleteDatabase(name);
    request.onsuccess=()=>resolve();
    request.onerror=()=>reject(request.error ?? new Error(`Could not remove ${name}.`));
    request.onblocked=()=>reject(new Error('Close other names and feelings tabs, then retry Reset all app data.'));
  });
}
/** Only app-owned data is removed. The stamp prevents stale open tabs restoring wiped snapshots. */
export async function resetAppData(closeStorage:()=>Promise<void>) {
  const id=crypto.randomUUID();
  // A persistent tombstone is necessary before deleting anything; fail safely if storage blocks it.
  try {localStorage.setItem(RESET_KEY,JSON.stringify({id,pending:true}));}
  catch {throw new Error('Reset could not start because browser storage is blocked or full. Allow storage or free space, then retry. No app data was removed.');}
  suspended=true;
  channel?.postMessage('reset');
  await closeStorage();
  for(const name of APP_DATABASES) await deleteDatabase(name);
  for(const storage of [localStorage,sessionStorage]) {
    for(const key of Object.keys(storage))
      if(key!==RESET_KEY && (key.startsWith('names-and-feelings.') || key.startsWith('bne.'))) storage.removeItem(key);
  }
  if('serviceWorker' in navigator) {
    const appScope=new URL('./',location.href).href;
    const registrations=await navigator.serviceWorker.getRegistrations();
    for(const registration of registrations) {
      const worker=registration.active ?? registration.waiting ?? registration.installing;
      if(registration.scope===appScope && worker && new URL(worker.scriptURL).pathname===new URL('sw.js',appScope).pathname) await registration.unregister();
    }
  }
  if('caches' in window) for(const name of await caches.keys())
    if(name.startsWith('bne-shell-') || name.startsWith('bne-dictionary-')) await caches.delete(name);
  localStorage.setItem(RESET_KEY,JSON.stringify({id,pending:false}));
  sessionStorage.setItem('names-and-feelings.just-reset','1');
}
export function consumeResetStart() {
  try {
    const reset=sessionStorage.getItem('names-and-feelings.just-reset')==='1';
    sessionStorage.removeItem('names-and-feelings.just-reset');
    return reset;
  } catch { return false; }
}
