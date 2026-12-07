import { DatabaseSync } from 'node:sqlite';
import { randomUUID, createHash } from 'node:crypto';
import { CardBlocks, CARDS_PER_BLOCK } from './card-blocks';
import { validIdentity, type Identity } from '../core/identity';
import { readCardChange, type LibraryUser, type LibraryProfile, type ProfileCard, type Preference } from '../core/library';

// shortcut: a single local user until authentication is added before deployment.
export const LOCAL_USER: LibraryUser = { id: 'local-user', name: 'Local user' };
export class LibraryStore {
  readonly db: DatabaseSync;
  constructor(path: string) {
    this.db = new DatabaseSync(path);
    this.db.function('card_key', { deterministic: true }, value => cardKey(String(value)));
    try {
      this.db.exec('PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000');
      const migrated = this.initialize();
      // Reclaim the old JSON/index pages once, after the atomic migration commits.
      if (migrated) this.db.exec('VACUUM; PRAGMA wal_checkpoint(TRUNCATE)');
    } catch (error) { this.db.close(); throw error; }
  }
  private initialize(): boolean {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const version = Number(this.db.prepare('PRAGMA user_version').get()!.user_version);
      if (version > 1) throw new Error('Unsupported library storage version.');
      const legacy = this.db.prepare('PRAGMA table_info(profile_cards)').all().some(column => column.name === 'card_data');
      if (legacy) {
        if (!this.db.prepare('PRAGMA table_info(profiles)').all().some(column => column.name === 'archived_at'))
          this.db.exec('ALTER TABLE profiles ADD COLUMN archived_at TEXT');
        this.db.exec('ALTER TABLE profile_cards RENAME TO legacy_profile_cards; ALTER TABLE profiles RENAME TO legacy_profiles');
      }
      this.db.exec(`
        CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, name TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS profiles (
          storage_id INTEGER PRIMARY KEY, id TEXT NOT NULL UNIQUE,
          user_id TEXT NOT NULL REFERENCES users(id),
          name TEXT NOT NULL CHECK(length(trim(name)) BETWEEN 1 AND 80),
          archived_at TEXT, next_card INTEGER NOT NULL DEFAULT 0
        );
        CREATE TABLE IF NOT EXISTS card_blocks (
          id INTEGER PRIMARY KEY, profile_key INTEGER NOT NULL REFERENCES profiles(storage_id),
          data BLOB NOT NULL, count INTEGER NOT NULL CHECK(count BETWEEN 0 AND ${CARDS_PER_BLOCK})
        );
        CREATE INDEX IF NOT EXISTS card_blocks_profile ON card_blocks(profile_key, count);
        CREATE TABLE IF NOT EXISTS profile_cards (
          profile_key INTEGER NOT NULL REFERENCES profiles(storage_id),
          card_key BLOB NOT NULL CHECK(length(card_key) = 16),
          block_id INTEGER NOT NULL REFERENCES card_blocks(id),
          slot INTEGER NOT NULL CHECK(slot BETWEEN 0 AND ${CARDS_PER_BLOCK - 1}),
          preference TEXT CHECK(preference IN ('liked', 'disliked')),
          saved INTEGER NOT NULL CHECK(saved IN (0, 1)),
          position INTEGER NOT NULL,
          PRIMARY KEY(profile_key, card_key),
          CHECK(preference IS NOT NULL OR saved = 1)
        ) WITHOUT ROWID;
      `);
      if (legacy) {
        this.db.exec(`INSERT INTO profiles (storage_id, id, user_id, name, archived_at)
          SELECT rowid, id, user_id, name, archived_at FROM legacy_profiles ORDER BY rowid`);
        const blocks = new CardBlocks(this.db);
        for (const row of this.db.prepare(`SELECT c.*, p.storage_id, p.user_id AS owner
          FROM legacy_profile_cards c JOIN profiles p ON p.id = c.profile_id ORDER BY c.rowid`).all()) {
          const card = JSON.parse(String(row.card_data)) as Identity;
          if (card.id !== row.card_id || row.user_id !== row.owner) throw new Error('Inconsistent legacy card ownership or ID.');
          this.write(Number(row.storage_id), String(row.profile_id), card,
            { preference: row.preference as Preference, saved: row.saved === 1 }, String(row.user_id), blocks);
        }
        blocks.flush();
        const oldCount = this.db.prepare('SELECT count(*) AS n FROM legacy_profile_cards').get()!.n;
        if (this.db.prepare('SELECT count(*) AS n FROM profile_cards').get()!.n !== oldCount)
          throw new Error('Card migration count mismatch.');
        // Verify every snapshot (including archived lists) before dropping the source table.
        const decoded = new CardBlocks(this.db);
        for (const row of this.db.prepare(`SELECT c.card_data, n.block_id, n.slot
          FROM legacy_profile_cards c JOIN profiles p ON p.id = c.profile_id
          JOIN profile_cards n ON n.profile_key = p.storage_id AND n.card_key = card_key(c.card_id)`).all()) {
          if (JSON.stringify(decoded.card(Number(row.block_id), Number(row.slot))) !== JSON.stringify(JSON.parse(String(row.card_data))))
            throw new Error('Card migration snapshot mismatch.');
        }
        this.db.exec('DROP TABLE legacy_profile_cards; DROP TABLE legacy_profiles');
      }
      const created = this.db.prepare('INSERT OR IGNORE INTO users VALUES (?, ?)').run(LOCAL_USER.id, LOCAL_USER.name);
      if (created.changes) this.db.prepare('INSERT INTO profiles (id, user_id, name) VALUES (?, ?, ?)').run('default', LOCAL_USER.id, 'My shortlist');
      if (this.db.prepare('PRAGMA foreign_key_check').all().length) throw new Error('Library foreign key check failed.');
      this.db.exec('PRAGMA user_version = 1; COMMIT');
      return legacy;
    } catch (error) { this.db.exec('ROLLBACK'); throw error; }
  }
  close() { this.db.close(); }
  profiles(userId = LOCAL_USER.id): LibraryProfile[] {
    return this.db.prepare('SELECT id, user_id AS userId, name FROM profiles WHERE user_id = ? AND archived_at IS NULL ORDER BY rowid').all(userId) as unknown as LibraryProfile[];
  }
  requireProfile(id: string, userId = LOCAL_USER.id) {
    const profile = this.db.prepare('SELECT storage_id FROM profiles WHERE id = ? AND user_id = ? AND archived_at IS NULL').get(id, userId);
    if (!profile) throw new Error('Profile not found.');
    return Number(profile.storage_id);
  }
  createProfile(name: unknown, userId = LOCAL_USER.id): LibraryProfile {
    if (typeof name !== 'string' || !name.trim() || name.trim().length > 80 || /[\p{C}\p{Zl}\p{Zp}]/u.test(name))
      throw new Error('Use a profile name between 1 and 80 characters.');
    const profile = { id: randomUUID(), userId, name: name.trim() };
    this.db.prepare('INSERT INTO profiles (id, user_id, name) VALUES (?, ?, ?)').run(profile.id, userId, profile.name);
    return profile;
  }
  deleteProfile(id: string, userId = LOCAL_USER.id) {
    this.requireProfile(id, userId);
    this.db.prepare('UPDATE profiles SET archived_at = ? WHERE id = ? AND user_id = ?')
      .run(new Date().toISOString(), id, userId);
  }
  cards(profileId: string, userId = LOCAL_USER.id): ProfileCard[] {
    const blocks = new CardBlocks(this.db);
    // One read snapshot also keeps the block/index pair consistent with concurrent writers.
    this.db.exec('BEGIN');
    try {
      const profileKey = this.requireProfile(profileId, userId);
      const cards = this.db.prepare('SELECT * FROM profile_cards WHERE profile_key = ? ORDER BY position DESC').all(profileKey).map(row => ({
        profileId, userId, card: blocks.card(Number(row.block_id), Number(row.slot)),
        preference: row.preference as Preference, saved: row.saved === 1,
      }));
      this.db.exec('COMMIT');
      return cards;
    } catch (error) { this.db.exec('ROLLBACK'); throw error; }
  }
  update(profileId: string, value: unknown, userId = LOCAL_USER.id): ProfileCard | null {
    const change = readCardChange(value);
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const profileKey = this.requireProfile(profileId, userId);
      const blocks = new CardBlocks(this.db);
      const result = this.write(profileKey, profileId, change.card, change, userId, blocks);
      blocks.flush();
      this.db.exec('COMMIT');
      return result;
    } catch (error) { this.db.exec('ROLLBACK'); throw error; }
  }
  private write(profileKey: number, profileId: string, card: Identity, change: { preference?: Preference; saved?: boolean }, userId: string, blocks: CardBlocks): ProfileCard | null {
    const key = cardKey(card.id);
    const existing = this.db.prepare('SELECT * FROM profile_cards WHERE profile_key = ? AND card_key = ?').get(profileKey, key);
    // A compact key never substitutes for the full ID; collisions fail without changing either card.
    if (existing && blocks.card(Number(existing.block_id), Number(existing.slot)).id !== card.id)
      throw new Error('Card key collision.');
    const preference = change.preference !== undefined ? change.preference : (existing?.preference ?? null) as Preference;
    const saved = change.saved ?? (existing?.saved === 1);
    if (preference === null && !saved) {
      if (existing) {
        this.db.prepare('DELETE FROM profile_cards WHERE profile_key = ? AND card_key = ?').run(profileKey, key);
        blocks.remove(Number(existing.block_id), Number(existing.slot));
      }
      return null;
    }
    if (existing) {
      blocks.replace(Number(existing.block_id), Number(existing.slot), card);
      this.db.prepare('UPDATE profile_cards SET preference = ?, saved = ? WHERE profile_key = ? AND card_key = ?')
        .run(preference, Number(saved), profileKey, key);
    } else {
      const { blockId, slot } = blocks.add(profileKey, card);
      const position = this.db.prepare('UPDATE profiles SET next_card = next_card + 1 WHERE storage_id = ? RETURNING next_card').get(profileKey)!.next_card;
      this.db.prepare('INSERT INTO profile_cards VALUES (?, ?, ?, ?, ?, ?, ?)')
        .run(profileKey, key, blockId, slot, preference, Number(saved), position);
    }
    return { profileId, userId, card, preference, saved };
  }
  importSaved(profileId: string, cards: unknown, userId = LOCAL_USER.id) {
    if (!Array.isArray(cards) || cards.length > 10000 || !cards.every(validIdentity))
      throw new Error('Use up to 10,000 valid saved cards.');
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const profileKey = this.requireProfile(profileId, userId);
      const blocks = new CardBlocks(this.db);
      for (const card of cards) this.write(profileKey, profileId, card, { saved: true }, userId, blocks);
      blocks.flush();
      this.db.exec('COMMIT');
    } catch (error) { this.db.exec('ROLLBACK'); throw error; }
    return this.cards(profileId, userId);
  }
}

function cardKey(id: string): Buffer {
  return createHash('sha256').update(id).digest().subarray(0, 16);
}
