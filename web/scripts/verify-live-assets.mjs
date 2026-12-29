/** Verify every published asset against a clean local build, including lazy assets. */
import { readdir, readFile, writeFile, mkdir } from "node:fs/promises";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
const base =
  process.env.BASE_URL || "https://govind-s-b.github.io/names-and-feelings/";
const root = new URL("../dist/", import.meta.url);
async function walk(dir, prefix = "") {
  const files = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (entry.isDirectory())
      files.push(
        ...(await walk(
          new URL(entry.name + "/", dir),
          prefix + entry.name + "/",
        )),
      );
    else files.push(prefix + entry.name);
  }
  return files;
}
const hash = (data) => createHash("sha256").update(data).digest("hex");
const files = [];
const pending = (await walk(root)).sort();
async function check(path) {
  const url = new URL(path, base);
  if (process.env.REVISION && !path.startsWith("assets/"))
    url.searchParams.set("v", process.env.REVISION);
  const response = await fetch(url, {
    cache: "no-store",
    signal: AbortSignal.timeout(30000),
  });
  assert.equal(response.status, 200, path);
  const actual = Buffer.from(await response.arrayBuffer());
  const expected = await readFile(new URL(path, root));
  assert.equal(hash(actual), hash(expected), path);
  const type = response.headers.get("content-type") || "";
  if (path.endsWith(".wasm")) assert.match(type, /^application\/wasm\b/i, path);
  if (path.endsWith(".js")) assert.match(type, /javascript/i, path);
  if (path.endsWith(".html")) assert.match(type, /text\/html/i, path);
  return {
    path,
    status: response.status,
    bytes: actual.length,
    sha256: hash(actual),
    contentType: type,
  };
}
for (let i = 0; i < pending.length; i += 6) {
  files.push(...(await Promise.all(pending.slice(i, i + 6).map(check))));
}
const result = {
  base,
  checkedAt: new Date().toISOString(),
  allMatchLocalBuild: true,
  files,
};
await mkdir(new URL("../docs/", import.meta.url), { recursive: true });
await writeFile(
  new URL("../docs/live-assets.json", import.meta.url),
  JSON.stringify(result, null, 2) + "\n",
);
console.log(
  `Verified ${files.length} live files: HTTP 200 and exact SHA-256 match to local build`,
);
