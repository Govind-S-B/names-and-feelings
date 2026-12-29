import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { WasmEngine } from '../core/wasm-engine';
import { spellingTableOffset } from '../web/wasm-plugin';

test('direct browser scores match the engine command, including after generation', async () => {
  const engine = await WasmEngine.load(readFileSync('engine/runtime.wasm'));
  const offset = spellingTableOffset();
  assert.ok(offset >= 0);
  const globals = globalThis as typeof globalThis & { __SPELLING_TABLE__?: number };
  globals.__SPELLING_TABLE__ = offset;
  try {
    const verify = (word: string) => assert.equal(engine.spellingBits(word), engine.call({op:'bits', word}));
    for (const word of ['', 'a', 'z', 'xyz', 'lumora', 'quartz']) verify(word);
    for (let seed = 1; seed <= 8; seed++) {
      const search = engine.create({mood: 'calm', seed, length: 7});
      for (const word of search.next(32).names) verify(word.toLowerCase());
      search.dispose();
    }
    assert.throws(() => engine.spellingBits('A'), /lowercase/);
  } finally {
    delete globals.__SPELLING_TABLE__;
  }
});
