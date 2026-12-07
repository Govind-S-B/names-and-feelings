import type { DatabaseSync } from 'node:sqlite';
import { brotliCompressSync, brotliDecompressSync, constants } from 'node:zlib';
import type { Identity } from '../core/identity';

// Bounded batches share repeated JSON without depending on today's generator or design libraries.
export const CARDS_PER_BLOCK = 128;
type Cards = (Identity | null)[];
export function encodeCards(cards: Cards): Buffer {
  return brotliCompressSync(Buffer.from(JSON.stringify(cards)), {
    params: { [constants.BROTLI_PARAM_QUALITY]: 6 },
  });
}
export function decodeCards(data: Uint8Array): Cards {
  try {
    const cards = JSON.parse(brotliDecompressSync(data).toString('utf8'));
    if (!Array.isArray(cards) || cards.length > CARDS_PER_BLOCK) throw new Error('Invalid block shape.');
    return cards as Cards;
  } catch (cause) { throw new Error('Unreadable card snapshot block.', { cause }); }
}

// This cache lasts one transaction/read, so another connection's writes can never leave it stale.
export class CardBlocks {
  private loaded = new Map<number, Cards>();
  private dirty = new Set<number>();
  constructor(private db: DatabaseSync) {}
  get(id: number): Cards {
    if (!this.loaded.has(id)) {
      const row = this.db.prepare('SELECT data FROM card_blocks WHERE id = ?').get(id);
      if (!row) throw new Error('Missing card snapshot block.');
      this.loaded.set(id, decodeCards(row.data as Uint8Array));
    }
    return this.loaded.get(id)!;
  }
  card(id: number, slot: number): Identity {
    const card = this.get(id)[slot];
    if (!card) throw new Error('Missing card snapshot.');
    return card;
  }
  add(profileKey: number, card: Identity): { blockId: number; slot: number } {
    const available = this.db.prepare('SELECT id FROM card_blocks WHERE profile_key = ? AND count < ? ORDER BY id DESC LIMIT 1')
      .get(profileKey, CARDS_PER_BLOCK);
    const blockId = available ? Number(available.id) : Number(this.db.prepare('INSERT INTO card_blocks (profile_key, data, count) VALUES (?, ?, 0)')
      .run(profileKey, encodeCards([])).lastInsertRowid);
    const cards = this.get(blockId);
    const free = cards.indexOf(null), slot = free < 0 ? cards.length : free;
    if (slot >= CARDS_PER_BLOCK) throw new Error('Card block is full.');
    cards[slot] = card;
    this.db.prepare('UPDATE card_blocks SET count = count + 1 WHERE id = ?').run(blockId);
    this.dirty.add(blockId);
    return { blockId, slot };
  }
  replace(id: number, slot: number, card: Identity) {
    if (JSON.stringify(this.card(id, slot)) === JSON.stringify(card)) return;
    this.get(id)[slot] = card;
    this.dirty.add(id);
  }
  remove(id: number, slot: number) {
    this.card(id, slot);
    this.get(id)[slot] = null;
    this.db.prepare('UPDATE card_blocks SET count = count - 1 WHERE id = ?').run(id);
    this.dirty.add(id);
  }
  flush() {
    for (const id of this.dirty) {
      const cards = this.get(id);
      if (cards.every(card => card === null)) this.db.prepare('DELETE FROM card_blocks WHERE id = ?').run(id);
      else this.db.prepare('UPDATE card_blocks SET data = ? WHERE id = ?').run(encodeCards(cards), id);
    }
    this.dirty.clear();
  }
}
