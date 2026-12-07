import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer, request } from 'node:http';
import { LegacyLibraryStore } from './fixtures/library-store-v0';
import { decodeCards } from '../server/card-blocks';
import { LibraryStore } from '../server/library-store';
import { libraryHandler } from '../server/library-api';
import { identityFor, cycleIdentity } from '../core/identity';
import { generatedImpression } from '../core/feelings';
import { readConfig } from '../core/workbench';

const card = identityFor(generatedImpression('Lumora'));
card.origin = { title: 'Calm', config: readConfig({ settings: { mood: 'calm', seed: 42 }, checked: false }) };

test('only current decisions survive; save is independent and full card data survives restart', () => {
  const directory = mkdtempSync(join(tmpdir(), 'bne-library-'));
  let store = new LibraryStore(join(directory, 'profiles.sqlite'));
  try {
    assert.deepEqual(store.cards('default'), []);
    const other = store.createProfile('Another brand');
    // Reading the library repeatedly must never insert a card.
    for (let i=0;i<4;i++) { store.cards('default'); store.profiles(); }
    assert.equal(store.db.prepare('SELECT count(*) AS n FROM profile_cards').get()!.n, 0);
    store.update('default', { card, preference: 'liked' });
    assert.equal(store.cards('default')[0].saved, false);
    store.update('default', { card, saved: true });
    store.update('default', { card, preference: 'disliked' });
    assert.equal(store.cards('default').length, 1);
    assert.equal(store.cards('default')[0].preference, 'disliked');
    assert.equal(store.cards('default')[0].saved, true);
    assert.deepEqual(store.cards('default')[0].card, card);
    assert.deepEqual(store.cards(other.id), []);
    store.update(other.id, { card, preference: 'liked' });
    assert.equal(store.cards('default')[0].preference, 'disliked');
    store.close(); store = new LibraryStore(join(directory, 'profiles.sqlite'));
    assert.deepEqual(store.cards('default')[0].card, card);
    store.update('default', { card, preference: null });
    assert.equal(store.cards('default')[0].saved, true);
    store.update('default', { card, saved: false });
    assert.deepEqual(store.cards('default'), []);
    assert.equal(store.cards(other.id).length, 1);
    assert.deepEqual(store.db.prepare("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name").all().map(r=>r.name), ['card_blocks','profile_cards','profiles','users']);
  } finally { store.close(); rmSync(directory, { recursive: true }); }
});

test('variants retain independent full snapshots; invalid requests and foreign profiles cannot change data', () => {
  const store = new LibraryStore(':memory:');
  try {
    const variant = cycleIdentity(card, 'font');
    store.update('default', { card, preference: 'liked' });
    store.update('default', { card: variant, saved: true });
    assert.equal(store.cards('default').length, 2);
    for (const invalid of [{ card }, { card, saved: 'yes' }, { card, preference: 'skip' }, { card, preference: undefined },
      { card: { ...card, fontId: 'missing' }, saved: true }, { card, saved: true, events: [] }])
      assert.throws(()=>store.update('default', invalid));
    store.db.prepare('INSERT INTO users VALUES (?, ?)').run('another-user', 'Another user');
    const foreign = store.createProfile('Private', 'another-user');
    assert.throws(()=>store.cards(foreign.id), /Profile not found/);
    assert.throws(()=>store.update(foreign.id, { card, saved: true }), /Profile not found/);
    assert.throws(()=>store.deleteProfile(foreign.id), /Profile not found/);
    assert.throws(()=>store.createProfile(' '));
    assert.throws(()=>store.importSaved('default', [card, { broken: true }]));
    assert.equal(store.cards('default').find(r=>r.card.id===card.id)!.saved, false);
    store.importSaved('default', [card, variant]); store.importSaved('default', [card]);
    assert.equal(store.cards('default').length, 2);
    assert.equal(store.cards('default').find(r=>r.card.id===card.id)!.preference, 'liked');
  } finally { store.close(); }
});

test('deleting a shortlist archives all its data, including the last shortlist, without resurrection on restart', () => {
  const directory = mkdtempSync(join(tmpdir(), 'bne-delete-profile-'));
  const path = join(directory, 'profiles.sqlite');
  let store = new LibraryStore(path);
  try {
    const other = store.createProfile('Keep');
    store.update('default', {card,saved:true,preference:'liked'});
    store.update(other.id, {card,preference:'disliked'});
    const before = store.db.prepare('SELECT * FROM profile_cards ORDER BY profile_key, card_key').all();
    store.deleteProfile('default');
    const archived = store.db.prepare("SELECT * FROM profiles WHERE id='default'").get()!;
    assert.equal(archived.name, 'My shortlist');
    assert.equal(archived.user_id, 'local-user');
    assert.ok(Number.isFinite(Date.parse(String(archived.archived_at))));
    assert.deepEqual(store.db.prepare('SELECT * FROM profile_cards ORDER BY profile_key, card_key').all(), before);
    assert.throws(()=>store.cards('default'), /Profile not found/);
    assert.throws(()=>store.update('default', {card, saved:false}), /Profile not found/);
    assert.throws(()=>store.importSaved('default', [card]), /Profile not found/);
    assert.throws(()=>store.deleteProfile('default'), /Profile not found/);
    assert.equal(store.cards(other.id)[0].preference, 'disliked');
    store.close();store = new LibraryStore(path);
    assert.deepEqual(store.profiles().map(p=>p.id),[other.id]);
    store.deleteProfile(other.id);
    store.close();store = new LibraryStore(path);
    assert.deepEqual(store.profiles(),[]);
    assert.deepEqual(store.db.prepare('SELECT * FROM profile_cards ORDER BY profile_key, card_key').all(), before);
    assert.equal(store.db.prepare('SELECT count(*) AS n FROM profiles WHERE archived_at IS NOT NULL').get()!.n,2);
    const fresh = store.createProfile('Fresh start');
    assert.deepEqual(store.cards(fresh.id),[]);
  } finally { store.close();rmSync(directory,{recursive:true}); }
});

test('existing databases gain archival support without changing profiles or cards', () => {
  const directory = mkdtempSync(join(tmpdir(), 'bne-archive-upgrade-'));
  const path = join(directory, 'profiles.sqlite');
  let store: LibraryStore | LegacyLibraryStore = new LegacyLibraryStore(path);
  try {
    store.update('default', {card, saved:true});
    // Recreate the schema that shipped before shortlist archival.
    store.db.exec('ALTER TABLE profiles DROP COLUMN archived_at');
    store.close(); store = new LibraryStore(path);
    assert.equal(store.profiles()[0].name, 'My shortlist');
    assert.deepEqual(store.cards('default')[0].card, card);
    assert.equal(store.db.prepare("SELECT archived_at FROM profiles WHERE id='default'").get()!.archived_at, null);
    const fresh = store.createProfile('After upgrade');
    assert.deepEqual(store.cards(fresh.id), []);
    store.deleteProfile('default');
    assert.equal(store.db.prepare('SELECT count(*) AS n FROM profile_cards').get()!.n, 1);
  } finally { store.close(); rmSync(directory, {recursive:true}); }
});

test('HTTP API validates writes, rejects cross-origin requests and never stores browsed cards', async () => {
  const store = new LibraryStore(':memory:');
  const handler = libraryHandler(store);
  const server = createServer((req,res)=>void handler(req,res,()=>{res.writeHead(404);res.end();}));
  await new Promise<void>(resolve=>server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${(server.address() as {port:number}).port}`;
  const patch = (value: unknown, headers = {}) => fetch(`${base}/api/profiles/default/cards`, {
    method: 'PATCH', headers: {'content-type':'application/json', ...headers}, body: JSON.stringify(value),
  });
  try {
    assert.equal((await fetch(`${base}/api/profiles`)).status, 200);
    assert.deepEqual(await (await fetch(`${base}/api/profiles/default/cards`)).json(), []);
    assert.equal((await patch({card,saved:true}, {origin:'https://example.com'})).status, 403);
    const foreignHostStatus = await new Promise<number | undefined>((resolve,reject)=>{
      const req = request(`${base}/api/profiles`, {headers:{host:'example.com'}}, res=>{res.resume();resolve(res.statusCode);});
      req.on('error',reject);req.end();
    });
    assert.equal(foreignHostStatus, 403);
    assert.equal((await patch({card,saved:true}, {'content-type':'text/plain'})).status, 400);
    assert.equal((await patch({card,saved:'yes'})).status, 400);
    assert.deepEqual(store.cards('default'), []);
    assert.equal((await patch({card,preference:'liked'}, {origin:base})).status, 200);
    assert.deepEqual((await (await fetch(`${base}/api/profiles/default/cards`)).json())[0].card, card);
    assert.equal((await patch({card,preference:null})).status, 200);
    assert.deepEqual(store.cards('default'), []);
    assert.equal((await fetch(`${base}/api/profiles/default`, {method:'DELETE',headers:{origin:'https://example.com'}})).status,403);
    assert.equal(store.profiles().length,1);
    await patch({card,preference:'liked',saved:true});
    assert.equal((await fetch(`${base}/api/profiles/default`, {method:'DELETE',headers:{origin:base}})).status,200);
    assert.equal((await patch({card,saved:false})).status,404);
    assert.equal((await fetch(`${base}/api/profiles/default/cards`)).status,404);
    assert.deepEqual(decodeCards(store.db.prepare('SELECT data FROM card_blocks').get()!.data as Uint8Array)[0], card);
    assert.deepEqual(store.profiles(),[]);
  } finally {
    await new Promise<void>((resolve,reject)=>server.close(error=>error?reject(error):resolve()));
    store.close();
  }
});
