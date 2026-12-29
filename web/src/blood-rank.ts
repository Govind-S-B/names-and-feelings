import { unitPhones } from "../../core/generator-meta";
import { replacementCost } from "../../core/substitutions";
import { UNITS, type Position } from "../../core/grammar";

import type { WasmEngine } from "../../core/wasm-engine";
import { gridSolver } from "./blood-fit";
type Fn = (...args: number[]) => number;
export function accelerator(
  instance: WebAssembly.Instance,
  engine: WasmEngine,
  table = engine.spellingTable(),
) {
  const { memory, beam, score } = instance.exports as unknown as {
    memory: WebAssembly.Memory;
    beam: Fn;
    score: Fn;
  };
  // Reserve our own pages above the stack. Both kernels are allocation-free.
  const start = memory.grow(6) * 65536;
  const solve = gridSolver(instance, start, engine);
  const data = new Uint32Array(memory.buffer, start, 32768);
  const costs = new Uint32Array(memory.buffer, start + 131072, 4096);
  const bank = new Uint32Array(memory.buffer, start + 147456, 6192);
  // Leave the spelling table outside the shared workspace.
  const bits = new Uint8Array(memory.buffer, start + 344064, 21952);
  bits.set(table);
  const ref = new Uint8Array(memory.buffer, start + 176128, 32);
  const batch = new Uint8Array(memory.buffer, start + 176160, 16 * 8192);
  const ranks = new Uint32Array(memory.buffer, start + 307232, 8192);
  // The beam only needs to know which suffixes fit. Build one table for
  // all lengths and syllable counts, independent of weights or user input.
  const phoneIds = new Map<string, number>();
  const plans: { packed: Uint8Array; fits: Uint8Array }[] = [];
  function plan(positions: Position[]) {
    const offsets = [];
    let at = 0;
    for (const position of positions) {
      const slot = UNITS[position];
      if (slot.length > 255 || at + 129 + slot.length * 24 > data.length)
        throw Error("Unsupported slot size");
      offsets.push(at + 1);
      data[at] = slot.length;
      at += 129;
      for (const token of slot) {
        const phones = unitPhones(token);
        if (phones.length > 7 || token.text.length > 14)
          throw Error("Unsupported token");
        data[at] = token.text.length;
        data[at + 1] = token.syllables;
        data[at + 2] = phones.length;
        for (let i = 0; i < token.text.length; i++)
          data[at + 3 + i] = token.text.charCodeAt(i);
        for (const [i, phone] of phones.entries()) {
          if (!phoneIds.has(phone)) phoneIds.set(phone, phoneIds.size);
          data[at + 17 + i] = phoneIds.get(phone)!;
        }
        at += 24;
      }
    }
    // A cell is indexed by 8 * remaining letters + remaining syllables.
    // With at most five vowel groups, carrying into the next row is invalid.
    let fits = new Uint8Array(128);
    fits[0] = 1;
    for (let i = positions.length - 1; i >= 0; i--) {
      data.set(fits, offsets[i]);
      const next = new Uint8Array(128);
      for (const token of UNITS[positions[i]]) {
        const delta = 8 * token.text.length + token.syllables;
        for (let j = 0; j + delta < 128; j++) {
          if (fits[j] && (j & 7) + token.syllables <= 5) next[j + delta] = 1;
        }
      }
      fits = next;
    }
    plans.push({ packed: Uint8Array.from(data.subarray(0, at)), fits });
  }
  function prepare() {
    // Clear any previous fit scratch before copying the packed plans.
    data.fill(0);
    for (let groups = 1; groups <= 5; groups++)
      for (const start of [false, true])
        for (const end of [false, true]) {
          if (groups === 1 && !start && !end) continue;
          const positions: Position[] = start ? ["o"] : [];
          for (let i = 0; i < groups; i++) {
            positions.push(
              i === groups - 1 && !end ? "f" : i === 0 && !start ? "i" : "n",
            );
            if (i + 1 < groups) positions.push("m");
          }
          if (end) positions.push("c");
          plan(positions);
        }
  }
  const search = (source: string[]) => {
    if (!source.length || source.length > 40) return;
    if (!plans.length) prepare();
    if (phoneIds.size * source.length > costs.length) return;
    for (const [phone, id] of phoneIds)
      for (let i = 0; i < source.length; i++)
        costs[id * source.length + i] = replacementCost(source[i], phone);
    return {
      expand(length: number, size: number, candidates: Map<string, number>) {
        for (const shape of plans) {
          if (!shape.fits[length * 8 + size]) continue;
          data.set(shape.packed);
          const count = beam(
            data.byteOffset,
            shape.packed.length,
            costs.byteOffset,
            costs.length,
            bank.byteOffset,
            bank.length,
            length,
            size,
            source.length,
          );
          if (count > 48) throw Error("Invalid beam");
          for (let i = 0; i < count; i++) {
            const p = bank[6144 + i];
            const word = String.fromCharCode(
              ...bank.subarray(p + 4, p + 4 + bank[p + 2]),
            );
            candidates.set(word, bank[p + 1]);
          }
        }
      },
      rank(reference: string, words: string[]) {
        if (!/^[a-z]{1,31}$/.test(reference) || words.length > ranks.length)
          return;
        for (let j = 0; j < reference.length; j++)
          ref[j] = reference.charCodeAt(j);
        for (let i = 0; i < words.length; i++) {
          const word = words[i];
          if (word.length > 15) return;
          batch[i * 16] = word.length;
          for (let j = 0; j < word.length; j++)
            batch[i * 16 + 1 + j] = word.charCodeAt(j);
        }
        if (
          score(
            ref.byteOffset,
            reference.length,
            batch.byteOffset,
            words.length * 16,
            bits.byteOffset,
            bits.length,
            ranks.byteOffset,
            words.length,
          )
        )
          return;
        const result = new Map<string, number>();
        for (let i = 0; i < words.length; i++)
          result.set(
            words[i],
            (ranks[i] >>> 16) + (ranks[i] & 65535) / 16 / (words[i].length + 1),
          );
        return result;
      },
    };
  };
  return { solve, search };
}
