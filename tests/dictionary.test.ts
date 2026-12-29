import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { Dictionary } from "../core/dictionary";
test("All 126052 encoded dictionary words/readings equal the Python dictionary", () => {
  const expected = JSON.parse(
    readFileSync(new URL("./dictionary-golden.json", import.meta.url), "utf8"),
  );
  const bytes = readFileSync(new URL("../data/cmudict.bin", import.meta.url));
  const dictionary = new Dictionary(bytes);
  const words = [...dictionary.words()];
  assert.equal(words.length, expected.count);
  assert.deepEqual(words, [...new Set(words)].sort());
  assert.equal(dictionary.count, expected.count);
  const rows = words.map((word: string) => [word, dictionary.get(word)]);
  assert.equal(
    createHash("sha256").update(JSON.stringify(rows)).digest("hex"),
    expected.sha256,
  );
  assert.equal(dictionary.get("zzzz-not-a-word"), undefined);
  assert.throws(() => new Dictionary(new Uint8Array([0, 1, 2, 3])));
});

test("Dictionary detects missing headwords, even between entries sharing a prefix", () => {
  const bytes = readFileSync(new URL("../data/cmudict.bin", import.meta.url));
  const dictionary = new Dictionary(bytes);
  const words = new Set(dictionary.words());
  for (const word of words) {
    const prefix = word.slice(0, -1);
    if (!words.has(prefix))
      assert.equal(dictionary.get(prefix), undefined, prefix);
    assert.equal(dictionary.get(word + "!"), undefined);
  }
  assert.throws(() => new Dictionary(bytes.subarray(0, -1)), /Truncated/);
});
