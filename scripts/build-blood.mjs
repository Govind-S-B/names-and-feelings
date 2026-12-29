import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import assert from "node:assert/strict";

const files = [
  "scripts/build-blood.mjs",
  "scripts/blood-ld",
  "engine/blood/main.blood",
  "engine/blood/package.blood",
];
const source = files
  .reduce(
    (hash, path) => hash.update(path).update(readFileSync(path)),
    createHash("sha256"),
  )
  .digest("hex");
const check = process.argv.includes("--check");
const manifest = "engine/blood/artifact.json";
if (!check) {
  const result = spawnSync(
    "blood",
    [
      "build",
      "rank.root",
      "--emit",
      "cdylib",
      "--target",
      "wasm32-unknown-unknown",
      "--release",
      "--opt",
      "z",
      "-o",
      "../rank.wasm",
    ],
    {
      cwd: "engine/blood",
      stdio: "inherit",
      env: { ...process.env, BLOOD_WASM_LD: resolve("scripts/blood-ld") },
    },
  );
  if (result.error) throw result.error;
  if (result.status) process.exit(result.status);
}
const bytes = readFileSync("engine/rank.wasm");
const binary = createHash("sha256").update(bytes).digest("hex");
const mod = new WebAssembly.Module(bytes);
assert.equal(WebAssembly.Module.imports(mod).length, 0);
const instance = new WebAssembly.Instance(mod);
for (const key of ["score", "beam", "partition", "log_weights"])
  assert.equal(typeof instance.exports[key], "function", key);
assert.equal(instance.exports.memory.buffer.byteLength, 65536);
if (check) {
  const current = JSON.parse(readFileSync(manifest, "utf8"));
  if (current.source !== source || current.binary !== binary)
    throw Error(
      "Stale Blood module. Run npm run build:blood with the toolchain in engine/blood/README.md.",
    );
} else {
  const toolchain = spawnSync("blood", ["--version"], { encoding: "utf8" })
    .stdout.trim()
    .split("\n")[0];
  writeFileSync(
    manifest,
    JSON.stringify({ source, binary, toolchain }, null, 2) + "\n",
  );
}
