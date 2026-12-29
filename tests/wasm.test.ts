import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { WasmEngine, NameStream } from "../core/wasm-engine";
import {
  MoodSpace,
  generate,
  MOODS,
  spellingBits,
  ENGINE_ID,
} from "../core/generator";
import { ENGINE_ID as WASM_ID } from "../engine/version";
import { parseSpelling } from "../core/inverter";
import type { Settings } from "../core/profile";
const engine = await WasmEngine.load(
  readFileSync(new URL("../engine/runtime.wasm", import.meta.url)),
);
function take(settings: Settings, count: number) {
  const search = engine.create(settings),
    names: string[] = [];
  try {
    while (names.length < count) {
      const next = search.next(Math.min(32, count - names.length));
      names.push(...next.names);
      if (next.done) break;
    }
    return names;
  } finally {
    search.dispose();
  }
}
test("WASM preserves every mood, structural controls, mixed moods and exact large integer seeds", () => {
  assert.equal(WASM_ID, ENGINE_ID);
  const cases: Settings[] = [
    ...Object.keys(MOODS).map((mood) => ({ mood })),
    ...[3, 4, 6, 8, 11, 14].map((length) => ({ length })),
    ...["vowel", "consonant", "cluster"].map((opening) => ({
      opening: opening as Settings["opening"],
      ending: "open" as const,
    })),
    ...[1, 2, 3, 4, 5].map((syllables) => ({
      syllables,
      length: syllables * 2 + 1,
    })),
    { moodMix: { future: 0.75, calm: 0.1, playful: 0.45 } },
    { moodMix: { calm: 0.3333333333333333, bold: 0.6666666666666666 } },
    { energy: 0, weight: 10, novelty: 10, ending: "closed" },
    { energy: 10, weight: 0, novelty: 0, seed: 0 },
    { seed: "-900719925474099399999999999999999" },
    { seed: "0xabcdef123456789abcdef" },
  ];
  for (const settings of cases) {
    const expected = new MoodSpace(settings);
    const search = engine.create(settings);
    assert.equal(search.capacity, expected.capacity, JSON.stringify(settings));
    assert.deepEqual(search.profile, expected.profile);
    search.dispose();
    assert.deepEqual(
      take(settings, 96),
      generate(settings, 96),
      JSON.stringify(settings),
    );
  }
  assert.equal(engine.sessions, 0);
});
test("WASM retains exact ranking, rejection and reverse probabilities", () => {
  for (const settings of [
    {},
    { mood: "future" },
    { moodMix: { calm: 0.8, playful: 0.4 } },
  ]) {
    const reference = new MoodSpace(settings),
      search = engine.create(settings);
    try {
      for (const word of [
        ...generate(settings, 24),
        "fuck",
        "cycy",
        "unknown",
        "nia",
      ]) {
        assert.deepEqual(search.judge(word), reference.judge(word), word);
        assert.equal(
          engine.spellingBits(word.toLowerCase()),
          spellingBits(word.toLowerCase()),
        );
      }
    } finally {
      search.dispose();
    }
    for (const word of generate(settings, 12)) {
      const parsed = parseSpelling(word),
        specific = { ...settings, ...parsed.structure };
      const ref = new MoodSpace(specific),
        other = engine.create(specific);
      try {
        assert.equal(
          other.probability(parsed.parts),
          ref.logProbability(parsed.parts),
        );
      } finally {
        other.dispose();
      }
    }
  }
});
test("retained streams replay speculative reads, continue pages and regenerate evicted history exactly", () => {
  const expected = generate({}, 900),
    stream = new NameStream(engine);
  stream.configure({});
  const read = (index: number) => {
    let result;
    do {
      result = stream.read(index);
    } while (result.pending);
    return result.value;
  };
  for (let i = 0; i < 600; i++) assert.equal(read(i), expected[i]);
  for (let i = 500; i < 900; i++) assert.equal(read(i), expected[i]);
  for (let i = 0; i < 24; i++) assert.equal(read(i), expected[i]);
  stream.configure({ seed: 7 });
  assert.equal(read(0), generate({ seed: 7 }, 1)[0]);
  stream.dispose();
  assert.equal(engine.sessions, 0);
});
test("WASM small spaces exhaust, validation leaves no session behind, and disposal is safe", () => {
  const settings = { length: 3, syllables: 1 };
  assert.deepEqual(take(settings, 4000), generate(settings, 4000));
  for (const bad of [
    { length: 2 },
    { length: 7.5 },
    { syllables: 6 },
    { opening: "bad" },
    { mood: "bad" },
    { moodMix: {} },
    { moodMix: { calm: -1 } },
    { mood: "calm", moodMix: { calm: 1 } },
    { seed: "no" },
    { seed: 1.2 },
    { energy: NaN },
    { blend: "bold" },
  ])
    assert.throws(() => engine.create(bad as Settings));
  const s = engine.create({});
  s.dispose();
  s.dispose();
  assert.throws(() => s.next(), /released/);
  assert.equal(engine.sessions, 0);
});
test("WASM matches the frozen 30,000-name reference sequences", () => {
  const fixtures = JSON.parse(
    readFileSync(new URL("./parity.json", import.meta.url), "utf8"),
  );
  for (const fixture of fixtures.longGenerators)
    assert.deepEqual(
      take(fixture.settings, fixture.names.length),
      fixture.names,
      JSON.stringify(fixture.settings),
    );
  assert.equal(engine.sessions, 0);
});

test("bounded pages preserve the frozen names without a growing contiguous prefix table", async () => {
  // Use a fresh instance. A previous test may already have generated 10,000
  // names and WebAssembly memory keeps its high-water allocation.
  const isolated = await WasmEngine.load(
    readFileSync(new URL("../engine/runtime.wasm", import.meta.url)),
  );
  const reference = JSON.parse(
    readFileSync(new URL("./parity.json", import.meta.url), "utf8"),
  ).longGenerators[0];
  const stream = new NameStream(isolated);
  stream.configure(reference.settings);
  let index = 0;
  for (const size of [1, 23, 24, 31, 32, 33, 56, ...Array(8).fill(100)]) {
    const end = index + size;
    while (index < end) {
      const next = stream.read(index, end);
      if (next.pending) continue;
      assert.equal(next.value, reference.names[index]);
      index++;
    }
  }
  assert.equal(index, 1_000);
  stream.dispose();
  assert.equal(isolated.sessions, 0);
  // 15.75 MiB was the peak of the reference 1,000-name benchmark.
  assert.ok(
    isolated.memoryBytes < 16_515_072 * 1.05,
    String(isolated.memoryBytes),
  );
});
