// Full result comparisons for both analysis paths. Run with node --import tsx.
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { accelerator } from "../../web/src/blood-rank.ts";
import { WasmEngine } from "../../core/wasm-engine.ts";
import {
  fitProfiles,
  parseSpelling,
  spellingPhoneSequence,
} from "../../core/inverter.ts";
import { installSearchKernel, suggest } from "../../core/substitutions.ts";
import { pronunciation } from "../../core/pronunciation.ts";
import { MOODS } from "../../core/profile.ts";
import { Dictionary } from "../../core/dictionary.ts";
const file = (name) => readFileSync(new URL("../../" + name, import.meta.url));
const engine = await WasmEngine.load(file("engine/runtime.wasm"));
const { instance } = await WebAssembly.instantiate(file("engine/rank.wasm"));
const { solve, search } = accelerator(
  instance,
  engine,
  Buffer.from(JSON.parse(file("core/prior.json")).trigram, "base64"),
);
let words = 0,
  keys = 0,
  fits = 0,
  total = 0;
function check(word, phones) {
  const r = pronunciation(phones, "test");
  let expected;
  try {
    installSearchKernel(undefined);
    expected = suggest(r, word, 20);
    installSearchKernel(search);
    const result = suggest(r, word, 20);
    assert.deepEqual(result, expected);
    keys += result.results.length;
    words++;
  } catch (e) {
    console.error("failed", word, phones.length);
    throw e;
  } finally {
    installSearchKernel(undefined);
  }
}
const dict = new Dictionary(file("data/cmudict.bin"));
for (const [i, word] of Array.from(dict.words()).entries())
  if (i % 2101 === 112) check(word, dict.get(word).at(-1));
for (const [ref, n] of [
  ["", 1],
  ["a", 2],
  ["iPhone", 6],
  ["a".repeat(31), 31],
  ["b".repeat(32), 32],
  ["ÆON 72", 6],
  ["a".repeat(40), 40],
  ["WATER", 41],
  ["Oli", 80],
]) {
  const phones = Array.from(
    { length: n },
    (_, i) => ["OW", "B", "AE", "L", "TH", "IY", "Z", "AA"][i % 8],
  );
  check(ref, phones);
}
console.log("dictionary & boundary cases", words, keys);
const moods = Object.keys(MOODS);
for (let i = 0; i < 30; i++) {
  const s = engine.create({
    mood: moods[i % 15],
    seed: 97042 + i,
    length: 3 + (i % 12),
  });
  const word = s.next(8).names.at(-1);
  s.dispose();
  const parsed = parseSpelling(word);
  check(word, spellingPhoneSequence(parsed));
  const mood = i < 15 ? moods[i] : undefined;
  const fast = solve(parsed, mood);
  const normal = fitProfiles(parsed, mood);
  assert.equal(fast.length, 1331);
  assert.deepEqual(fast, normal);
  fits++;
  total += fast.length;
  if (fits % 5 === 0) console.log("verified grids", fits, "scores", total);
}
assert.equal(engine.sessions, 0);
assert.equal(instance.exports.memory.buffer.byteLength, 7 * 65536);
console.log(
  JSON.stringify({
    words,
    suggestions: keys,
    grids: fits,
    scores: total,
    open: engine.sessions,
  }),
);
