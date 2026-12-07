// Frozen pre-compression implementation (a5c1c1c) for migration tests and honest benchmarks.
import { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import { validIdentity, type Identity } from '../../core/identity';
import { readCardChange, type LibraryUser, type LibraryProfile, type ProfileCard, type Preference } from '../../core/library';

// shortcut: a single local user until authentication is added before deployment.
export const LOCAL_USER: LibraryUser = { id: 'local-user', name: 'Local user' };
export class LegacyLibraryStore {
  readonly db: DatabaseSync;
  constructor(path: string) {
    this.db = new DatabaseSync(path);
    this.db.exec(`
      PRAGMA foreign_keys = ON;
      PRAGMA journal_mode = WAL;
      PRAGMA busy_timeout = 5000;
      CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, name TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS profiles (
        id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id),
        name TEXT NOT NULL CHECK(length(trim(name)) BETWEEN 1 AND 80),
        archived_at TEXT
      );
      CREATE TABLE IF NOT EXISTS profile_cards (
        profile_id TEXT NOT NULL REFERENCES profiles(id),
        card_id TEXT NOT NULL,
        user_id TEXT NOT NULL REFERENCES users(id),
        card_data TEXT NOT NULL CHECK(json_valid(card_data)),
        preference TEXT CHECK(preference IN ('liked', 'disliked')),
        saved INTEGER NOT NULL CHECK(saved IN (0, 1)),
        PRIMARY KEY(profile_id, card_id),
        CHECK(preference IS NOT NULL OR saved = 1)
      );
    `);
    if (!this.db.prepare('PRAGMA table_info(profiles)').all().some(column => column.name === 'archived_at'))
      this.db.exec('ALTER TABLE profiles ADD COLUMN archived_at TEXT');
    const created = this.db.prepare('INSERT OR IGNORE INTO users VALUES (?, ?)').run(LOCAL_USER.id, LOCAL_USER.name);
    if (created.changes) this.db.prepare('INSERT INTO profiles (id, user_id, name) VALUES (?, ?, ?)').run('default', LOCAL_USER.id, 'My shortlist');
  }
  close() { this.db.close(); }
  profiles(userId = LOCAL_USER.id): LibraryProfile[] {
    return this.db.prepare('SELECT id, user_id AS userId, name FROM profiles WHERE user_id = ? AND archived_at IS NULL ORDER BY rowid').all(userId) as unknown as LibraryProfile[];
  }
  requireProfile(id: string, userId = LOCAL_USER.id) {
    if (!this.db.prepare('SELECT id FROM profiles WHERE id = ? AND user_id = ? AND archived_at IS NULL').get(id, userId))
      throw new Error('Profile not found.');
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
    this.requireProfile(profileId, userId);
    return this.db.prepare('SELECT * FROM profile_cards WHERE profile_id = ? ORDER BY rowid DESC').all(profileId).map(row => ({
      profileId, userId: String(row.user_id), card: JSON.parse(String(row.card_data)),
      preference: row.preference as Preference, saved: row.saved === 1,
    }));
  }
  update(profileId: string, value: unknown, userId = LOCAL_USER.id): ProfileCard | null {
    this.requireProfile(profileId, userId);
    const change = readCardChange(value);
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const result = this.write(profileId, change.card, change, userId);
      this.db.exec('COMMIT');
      return result;
    } catch (error) { this.db.exec('ROLLBACK'); throw error; }
  }
  private write(profileId: string, card: Identity, change: { preference?: Preference; saved?: boolean }, userId: string): ProfileCard | null {
    const existing = this.db.prepare('SELECT preference, saved FROM profile_cards WHERE profile_id = ? AND card_id = ?').get(profileId, card.id);
    const preference = change.preference !== undefined ? change.preference : (existing?.preference ?? null) as Preference;
    const saved = change.saved ?? (existing?.saved === 1);
    if (preference === null && !saved) {
      this.db.prepare('DELETE FROM profile_cards WHERE profile_id = ? AND card_id = ?').run(profileId, card.id);
      return null;
    }
    this.db.prepare(`INSERT INTO profile_cards VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(profile_id, card_id) DO UPDATE SET
        user_id = excluded.user_id, card_data = excluded.card_data,
        preference = excluded.preference, saved = excluded.saved`).run(profileId, card.id, userId, JSON.stringify(card), preference, Number(saved));
    return { profileId, userId, card, preference, saved };
  }
  importSaved(profileId: string, cards: unknown, userId = LOCAL_USER.id) {
    this.requireProfile(profileId, userId);
    if (!Array.isArray(cards) || cards.length > 10000 || !cards.every(validIdentity))
      throw new Error('Use up to 10,000 valid saved cards.');
    this.db.exec('BEGIN IMMEDIATE');
    try {
      for (const card of cards) this.write(profileId, card, { saved: true }, userId);
      this.db.exec('COMMIT');
    } catch (error) { this.db.exec('ROLLBACK'); throw error; }
    return this.cards(profileId, userId);
  }
}
