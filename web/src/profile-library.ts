import { readCardChange, type CardChange, type LibraryProfile, type ProfileCard } from '../../core/library';
import { assertDataWritable } from './studio-reset';

const user = { id: 'local-user', name: 'This browser' };
type Profile = LibraryProfile & { archived?: boolean };
let opening: Promise<IDBDatabase> | undefined;

function openLibrary() {
  return opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('names-and-feelings-library', 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      const profiles = db.createObjectStore('profiles', { autoIncrement: true });
      profiles.createIndex('id', 'id', { unique: true });
      profiles.add({ id: 'default', name: 'My shortlist', userId: user.id });
      const cards = db.createObjectStore('cards', { autoIncrement: true });
      cards.createIndex('profile', 'profileId');
      cards.createIndex('identity', ['profileId', 'card.id'], { unique: true });
    };
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => { db.close(); opening = undefined; };
      resolve(db);
    };
  }).catch(error => { opening = undefined; throw error; });
}

function result<T>(request: IDBRequest<T>) {
  return new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

// Serialize partial updates across tabs. Only report success after the commit.
async function transact<T>(mode: IDBTransactionMode, work: (profiles: IDBObjectStore, cards: IDBObjectStore) => Promise<T>) {
  const db = await openLibrary();
  assertDataWritable();
  const tx = db.transaction(['profiles', 'cards'], mode);
  const committed = new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error ?? new Error('Shortlist change was interrupted.'));
  });
  try {
    const value = await work(tx.objectStore('profiles'), tx.objectStore('cards'));
    await committed;
    return value;
  } catch (error) {
    try { tx.abort(); } catch { /* Already aborted. */ }
    await committed.catch(() => {});
    throw error;
  }
}

export const listProfiles = () => transact('readonly', async profiles => ({
  user, profiles: (await result(profiles.getAll()) as Profile[]).filter(p => !p.archived),
}));

export async function createProfile(name: string) {
  if (!name.trim() || name.trim().length > 80 || /[\p{C}\p{Zl}\p{Zp}]/u.test(name))
    throw new Error('Use a profile name between 1 and 80 characters.');
  const profile = { id: crypto.randomUUID(), userId: user.id, name: name.trim() };
  return transact('readwrite', async profiles => {
    await result(profiles.add(profile));
    return profile;
  });
}

async function active(profiles: IDBObjectStore, id: string) {
  const cursor = await result(profiles.index('id').openCursor(id));
  if (!cursor || cursor.value.archived) throw new Error('Shortlist not found.');
  return cursor;
}

export const deleteProfile = (id: string) => transact('readwrite', async profiles => {
  const cursor = await active(profiles, id);
  await result(cursor.update({ ...cursor.value, archived: true }));
});

export const loadProfileCards = (id: string) => transact('readonly', async (profiles, cards) => {
  await active(profiles, id);
  return (await result(cards.index('profile').getAll(id)) as ProfileCard[]).reverse();
});

async function write(cards: IDBObjectStore, profileId: string, change: CardChange) {
  const cursor = await result(cards.index('identity').openCursor([profileId, change.card.id]));
  const previous: ProfileCard | undefined = cursor?.value;
  const preference = change.preference === undefined ? previous?.preference ?? null : change.preference;
  const saved = change.saved ?? previous?.saved ?? false;
  if (!preference && !saved) {
    if (cursor) await result(cursor.delete());
    return null;
  }
  const row = { profileId, userId: user.id, card: change.card, preference, saved };
  await result(cursor ? cursor.update(row) : cards.add(row));
  return row;
}

export async function updateProfileCard(id: string, input: CardChange) {
  const change = readCardChange(input);
  return transact('readwrite', async (profiles, cards) => {
    await active(profiles, id);
    return write(cards, id, change);
  });
}

export async function importSavedCards(id: string, input: unknown) {
  if (!Array.isArray(input) || input.length > 10000) throw new Error('Use up to 10,000 saved cards.');
  const changes = input.map(card => readCardChange({ card, saved: true }));
  await transact('readwrite', async (profiles, cards) => {
    await active(profiles, id);
    for (const change of changes) await write(cards, id, change);
  });
  return loadProfileCards(id);
}
