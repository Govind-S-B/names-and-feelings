/** Pack an upstream CMUdict text file. Usage: node scripts/pack-dictionary.mjs path/to/cmudict.dict */
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { createHash } from "node:crypto";
const source = await readFile(process.argv[2]);
const entries = new Map();
for (const line of source.toString("utf8").split("\n")) {
  const i = line.indexOf(" ");
  if (i < 0) continue;
  const word = line.slice(0, i).replace(/\(\d+\)$/, ""),
    phones = line
      .slice(i + 1)
      .split("#")[0]
      .trim()
      .split(/\s+/);
  if (!phones[0]) continue;
  const list = entries.get(word) || [];
  list.push(phones);
  entries.set(word, list);
}
const sorted = [...entries].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
const phones = [...new Set(sorted.flatMap(([, r]) => r.flat()))].sort();
const indexes = new Map(phones.map((p, i) => [p, i]));
const encoder = new TextEncoder(),
  blockSize = 32,
  offsets = [],
  bytes = [],
  readingsBytes = [];
function append(out, previous, current, flag = 0) {
  let prefix = 0;
  while (prefix < previous.length && previous[prefix] === current[prefix])
    prefix++;
  if (prefix > 31) throw new Error("Dictionary prefix exceeds five bits");
  out.push(prefix | flag, ...current.slice(prefix));
}
if (phones.length > 192) throw new Error("Too many distinct phones");
let previousWord = [],
  previousPhones = [];
for (let i = 0; i < sorted.length; i++) {
  const [word, readings] = sorted[i];
  if (!/^[\x20-\x7E]+$/.test(word) || !readings.length)
    throw new Error("Expected printable ASCII and at least one reading");
  if (i % blockSize === 0) {
    offsets.push(bytes.length, readingsBytes.length);
    previousWord = previousPhones = [];
  }
  const encoded = encoder.encode(word);
  append(bytes, previousWord, encoded);
  previousWord = encoded;
  for (const [index, reading] of readings.entries()) {
    const ids = reading.map((p) => 64 + indexes.get(p));
    append(readingsBytes, previousPhones, ids, index ? 32 : 0);
    previousPhones = ids;
  }
}
offsets.push(bytes.length, readingsBytes.length);
const header = Buffer.from(
  JSON.stringify({
    phones,
    blockSize,
    count: sorted.length,
    sourceSha256: createHash("sha256").update(source).digest("hex"),
  }),
);
const head = Buffer.alloc(8 + header.length + (offsets.length - 2) * 2);
head.write("BNE2");
head.writeUInt32LE(header.length, 4);
header.copy(head, 8);
// A pair of block lengths fits in four bytes. Accumulate offsets once
// on load so that lookups still jump straight to the requested block.
for (let i = 0; i < offsets.length - 2; i++)
  head.writeUInt16LE(offsets[i + 2] - offsets[i], 8 + header.length + i * 2);
await mkdir("data", { recursive: true });
await writeFile(
  "data/cmudict.bin",
  Buffer.concat([head, Buffer.from(bytes), Buffer.from(readingsBytes)]),
);
console.log({
  words: sorted.length,
  bytes: head.length + bytes.length + readingsBytes.length,
  sourceSha256: createHash("sha256").update(source).digest("hex"),
});
