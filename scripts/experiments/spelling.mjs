// From repo root with WABT installed: node --import tsx scripts/experiments/spelling.mjs
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { WasmEngine } from '../../core/wasm-engine.ts';
import { spellingTableOffset } from '../../web/wasm-plugin.ts';

const temp = mkdtempSync(join(tmpdir(), 'spelling-'));
let code;
try {
  const out = join(temp, 'spelling.wasm');
  execFileSync('wat2wasm', ['scripts/experiments/spelling.wat', '-o', out]);
  code = readFileSync(out);
} finally { rmSync(temp, {recursive:true, force:true}); }
const {memory, sum} = (await WebAssembly.instantiate(code)).instance.exports;
const bytes = new Uint8Array(memory.buffer);
bytes.set(Buffer.from(JSON.parse(readFileSync('core/prior.json')).trigram,'base64'), 256);
const engine = await WasmEngine.load(readFileSync('engine/runtime.wasm'));
globalThis.__SPELLING_TABLE__ = spellingTableOffset();
assert.ok(globalThis.__SPELLING_TABLE__ >= 0);
const words = [];
for (let seed = 1; seed <= 8; seed++) {
  const search = engine.create({mood:'calm', seed, length:7});
  words.push(...search.next(32).names.map(word => word.toLowerCase()));
  search.dispose();
}
const methods = {
  command: word => engine.call({op:'bits', word}),
  handwritten(word) {
    assert.ok(word.length < 256);
    for (let i = 0; i < word.length; i++) bytes[i] = word.charCodeAt(i);
    return sum(word.length) / 16 / (word.length + 1);
  },
  direct: word => engine.spellingBits(word),
};
const expected = words.map(methods.command);
let checksum = 0;
for (const [method, score] of Object.entries(methods)) {
  assert.deepEqual(words.map(score), expected);
  const times = [];
  for (let round = 0; round < 9; round++) {
    const start = performance.now();
    for (let i = 0; i < 100; i++) for (const word of words) checksum += score(word);
    times.push(performance.now() - start);
  }
  console.log({method, scores: words.length * 100, medianMs: times.sort((a,b)=>a-b)[4]});
}
console.log({checksum});
