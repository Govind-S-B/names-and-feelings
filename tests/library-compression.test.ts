import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { brotliCompressSync } from 'node:zlib';
import { LibraryStore } from '../server/library-store';
import { LegacyLibraryStore } from './fixtures/library-store-v0';
import { CARDS_PER_BLOCK, decodeCards } from '../server/card-blocks';
import { identityFor, cycleIdentity } from '../core/identity';
import { generatedImpression } from '../core/feelings';
import { readConfig } from '../core/workbench';

const card = identityFor(generatedImpression('Lumora'));
card.origin = { title: 'Calm', config: readConfig({ settings: { mood: 'calm', seed: '123456789012345678901234567890' } }) };
function allSnapshots(db: DatabaseSync) {
  return db.prepare(`SELECT p.id, p.user_id, c.* FROM profile_cards c JOIN profiles p ON p.storage_id=c.profile_key
    ORDER BY p.id, c.position DESC`).all().map(row => ({
      profileId: row.id, userId: row.user_id, preference: row.preference, saved: row.saved === 1,
      card: decodeCards(db.prepare('SELECT data FROM card_blocks WHERE id=?').get(row.block_id!)!.data as Uint8Array)[Number(row.slot)],
    }));
}

test('legacy migration retains every field, order, owner and archived shortlist; restart is idempotent', () => {
  const dir = mkdtempSync(join(tmpdir(), 'bne-compression-migrate-')), path = join(dir, 'library.sqlite');
  let store: LibraryStore | LegacyLibraryStore = new LegacyLibraryStore(path);
  try {
    const second = store.createProfile('Archived brand');
    store.db.prepare('INSERT INTO users VALUES (?, ?)').run('other-user','Other user');
    const foreign = store.createProfile('Foreign brand', 'other-user');
    const variant = cycleIdentity(card, 'palette');
    const differentSnapshot = structuredClone(card);
    differentSnapshot.createdAt += 1;
    differentSnapshot.origin!.title = 'Same identity, another exact snapshot';
    // Existing nested fields must survive even if current libraries do not know them.
    Object.assign(differentSnapshot.palette, { analysisVersion: 'old-1', note: 'Original note — 日本語' });
    store.update('default', {card, saved:true, preference:'liked'});
    store.update('default', {card:variant, preference:'disliked'});
    store.update(second.id, {card:differentSnapshot, saved:true});
    store.update(foreign.id, {card, preference:'liked'}, 'other-user');
    const expected = [...store.cards('default'), ...store.cards(second.id), ...store.cards(foreign.id,'other-user')]
      .sort((a,b) => a.profileId.localeCompare(b.profileId));
    store.deleteProfile(second.id);
    const profiles = store.db.prepare('SELECT id,user_id,name,archived_at FROM profiles ORDER BY id').all();
    store.close(); store = new LibraryStore(path);
    assert.deepEqual(allSnapshots(store.db).sort((a,b)=>String(a.profileId).localeCompare(String(b.profileId))), expected);
    assert.deepEqual(store.db.prepare('SELECT id,user_id,name,archived_at FROM profiles ORDER BY id').all(),profiles);
    assert.deepEqual(store.cards('default').map(row=>row.card.id),[variant.id,card.id]);
    assert.throws(()=>store.cards(second.id), /Profile not found/);
    assert.throws(()=>store.cards(foreign.id), /Profile not found/);
    const blocks = store.db.prepare('SELECT * FROM card_blocks ORDER BY id').all();
    store.close(); store = new LibraryStore(path);
    assert.deepEqual(store.db.prepare('SELECT * FROM card_blocks ORDER BY id').all(),blocks);
    assert.deepEqual(store.db.prepare('PRAGMA foreign_key_check').all(),[]);
    assert.equal(store.db.prepare('PRAGMA integrity_check').get()!.integrity_check,'ok');
  } finally { store.close(); rmSync(dir,{recursive:true}); }
});

test('failed legacy migration rolls back schema and every row, releases locks and can be retried', () => {
  const dir=mkdtempSync(join(tmpdir(),'bne-compression-rollback-')),path=join(dir,'library.sqlite');
  const legacy=new LegacyLibraryStore(path);
  legacy.update('default',{card,saved:true});
  legacy.db.prepare('UPDATE profile_cards SET card_id=?').run('incorrect');
  const before=legacy.db.prepare('SELECT * FROM profile_cards').all();legacy.close();
  try {
    assert.throws(()=>new LibraryStore(path), /Inconsistent legacy/);
    const raw=new DatabaseSync(path);
    assert.deepEqual(raw.prepare('SELECT * FROM profile_cards').all(),before);
    assert.equal(raw.prepare('PRAGMA user_version').get()!.user_version,0);
    assert.equal(raw.prepare("SELECT count(*) AS n FROM sqlite_master WHERE name LIKE 'legacy_%'").get()!.n,0);
    raw.prepare('UPDATE profile_cards SET card_id=?').run(card.id);raw.close();
    const migrated=new LibraryStore(path);
    assert.deepEqual(migrated.cards('default')[0].card,card);migrated.close();
  } finally { rmSync(dir,{recursive:true}); }
});

test('state-only updates do not recompress; failed snapshot writes roll back the state and data', () => {
  const store=new LibraryStore(':memory:');
  try {
    store.update('default',{card,saved:true});
    const before=store.db.prepare('SELECT data FROM card_blocks').get()!.data;
    store.db.exec("CREATE TEMP TRIGGER reject_payload BEFORE UPDATE OF data ON card_blocks BEGIN SELECT RAISE(ABORT, 'simulated disk failure'); END");
    store.update('default',{card,preference:'disliked'});
    assert.deepEqual(store.db.prepare('SELECT data FROM card_blocks').get()!.data,before);
    assert.throws(()=>store.update('default',{card:{...card,createdAt:card.createdAt+1},preference:'liked'}), /simulated disk failure/);
    assert.deepEqual(store.cards('default')[0],{profileId:'default',userId:'local-user',card,preference:'disliked',saved:true});
  } finally { store.close(); }
});

test('batches are bounded, holes are reused, order is preserved and unreferenced snapshots are removed', () => {
  const store=new LibraryStore(':memory:');
  try {
    const cards=Array.from({length:CARDS_PER_BLOCK+2},(_,i)=>identityFor(generatedImpression('Lumora'),i));
    // Palette repetitions can share IDs; use genuine font variants to get enough independent cards.
    for(let i=0;i<cards.length;i++) {
      cards[i].name += String.fromCharCode(65+Math.floor(i/26),65+i%26);
      cards[i].id = cards[i].name.toLowerCase()+cards[i].id.slice(cards[i].id.indexOf('|'));
    }
    store.importSaved('default',cards);
    assert.equal(store.db.prepare('SELECT count(*) AS n FROM card_blocks').get()!.n,2);
    assert.deepEqual(store.cards('default').map(r=>r.card),[...cards].reverse());
    store.update('default',{card:cards[0],saved:false});
    assert.ok(!allSnapshots(store.db).some(r=>r.card!.id===cards[0].id));
    const replacement=cycleIdentity(cards[0],'font');
    store.update('default',{card:replacement,saved:true});
    assert.equal(store.cards('default')[0].card.id,replacement.id);
    assert.equal(store.db.prepare('SELECT count(*) AS n FROM card_blocks').get()!.n,2);
    for(const row of store.cards('default')) store.update('default',{card:row.card,saved:false});
    assert.equal(store.db.prepare('SELECT count(*) AS n FROM card_blocks').get()!.n,0);
    assert.equal(store.db.prepare('SELECT count(*) AS n FROM profile_cards').get()!.n,0);
  } finally { store.close(); }
});

test('multiple connections observe fresh snapshots; compact key collisions and corrupted blocks fail closed', () => {
  const dir=mkdtempSync(join(tmpdir(),'bne-compression-connections-')),path=join(dir,'library.sqlite');
  const a=new LibraryStore(path), b=new LibraryStore(path);
  try {
    a.update('default',{card,saved:true});
    assert.deepEqual(b.cards('default')[0].card,card);
    const changed={...card,createdAt:card.createdAt+1};
    b.update('default',{card:changed,preference:'liked'});
    assert.deepEqual(a.cards('default')[0].card,changed);
    const variant=cycleIdentity(card,'font');
    a.db.prepare('UPDATE profile_cards SET card_key=card_key(?)').run(variant.id);
    assert.throws(()=>b.update('default',{card:variant,saved:true}), /Card key collision/);
    assert.deepEqual(a.cards('default')[0].card,changed);
    a.db.prepare('UPDATE card_blocks SET data=?').run(brotliCompressSync(Buffer.from('invalid json')));
    assert.throws(()=>b.cards('default'), /Unreadable card snapshot block/);
    assert.throws(()=>b.update('default',{card:variant,saved:false}), /Unreadable card snapshot block/);
    assert.equal(a.db.prepare('SELECT count(*) AS n FROM profile_cards').get()!.n,1);
  } finally {a.close();b.close();rmSync(dir,{recursive:true});}
});
