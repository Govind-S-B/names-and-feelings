import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { accelerator } from "../web/src/blood-rank";
import { WasmEngine } from "../core/wasm-engine";
import { fitProfiles, parseSpelling } from "../core/inverter";
import { installSearchKernel, suggest } from "../core/substitutions";
import { pronunciation } from "../core/pronunciation";
import prior from "../core/prior.json";
import { MOODS } from "../core/profile";

const wasm = (name: string) =>
  readFileSync(new URL("../engine/" + name + ".wasm", import.meta.url));
const engine = await WasmEngine.load(wasm("runtime"));
const { instance } = await WebAssembly.instantiate(wasm("rank"));
const { solve, search } = accelerator(
  instance,
  engine,
  Buffer.from(prior.trigram, "base64"),
);

test("Blood fits match the full reference grid, including score ties", () => {
  for (const word of ["figma", "orbit", "strip"]) {
    const parsed = parseSpelling(word);
    const expected = fitProfiles(parsed);
    const actual = solve(parsed);
    assert.equal(actual?.length, 1331);
    for (let i = 0; i < expected.length; i++)
      assert.deepEqual(actual?.[i], expected[i], word + " rank " + i);
  }
});

test("Every recipe uses the same token weights as the generator", () => {
  const parsed = parseSpelling("Lumora");
  for (const mood of Object.keys(MOODS)) {
    const results = solve(parsed, mood)!;
    for (const [score, dials] of [results[0], results[665], results[1330]]) {
      const session = engine.create({ ...parsed.structure, mood, ...dials });
      try {
        const recipe = MOODS[mood as keyof typeof MOODS];
        const penalty =
          (["energy", "weight", "novelty"] as const).reduce(
            (s, k) => s + ((dials[k] - recipe[k]) / 5) ** 2,
            0,
          ) * 0.5;
        assert.ok(
          Math.abs(score - (session.probability(parsed.parts) - penalty)) <
            1e-12,
        );
      } finally {
        session.dispose();
      }
    }
  }
  assert.equal(engine.sessions, 0);
});

test("Blood beam, spelling costs and edits agree across shared scratch reuse", () => {
  const parsed = parseSpelling("figma");
  const before = solve(parsed);
  for (const [word, phones] of [
    ["Figma", "F IH G M AH"],
    ["Quill", "K W IH L"],
    ["Oracle", "AO R AH K AH L"],
    ["Aéon", "IY AA N"],
    ["Marinando", "M ER IY N AH N D OW"],
  ]) {
    const reading = pronunciation(phones.split(" "), "test");
    const expected = suggest(reading, word, 20);
    try {
      installSearchKernel(search);
      assert.deepEqual(suggest(reading, word, 20), expected);
    } finally {
      installSearchKernel(undefined);
    }
    assert.deepEqual(solve(parsed), before);
  }
  assert.equal(search(Array(41).fill("AH")), undefined);
  assert.equal(search(["IY"])?.rank("a".repeat(32), ["aa"]), undefined);
  assert.equal(
    (instance.exports.memory as WebAssembly.Memory).buffer.byteLength,
    7 * 65536,
  );
});
