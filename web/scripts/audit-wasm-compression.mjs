import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import assert from "node:assert/strict";
import { readFile, writeFile, mkdtemp, rm } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  gzipSync,
  gunzipSync,
  brotliCompressSync,
  brotliDecompressSync,
  constants,
} from "node:zlib";
import { tmpdir, cpus, loadavg } from "node:os";
import { join, resolve } from "node:path";
import { chromium } from "playwright";
import { createServer } from "vite";
import { WasmEngine } from "../../core/wasm-engine.ts";
const git = (...args) =>
  execFileSync("git", args, { maxBuffer: 16 * 1024 * 1024 });
const digest = (b) => createHash("sha256").update(b).digest("hex");
const original = git("show", "32c3f94:engine/runtime.wasm");
const current = git("show", "HEAD:engine/runtime.wasm");
const candidates = [{ name: "current", bytes: current }];
for (const arg of process.argv.filter((a) => a.startsWith("--variant="))) {
  const value = arg.slice(10),
    at = value.indexOf("=");
  assert.ok(at > 0, "Use --variant=name=/path/to.wasm");
  candidates.push({
    name: value.slice(0, at),
    bytes: await readFile(value.slice(at + 1)),
  });
}
const external = [];
for (const [name, args] of [
  ["xz", ["-9e", "-c"]],
  ["zstd", ["--ultra", "-22", "-q", "-c"]],
]) {
  try {
    external.push({
      name,
      args,
      version: execFileSync(name, ["--version"], { encoding: "utf8" }).split(
        "\n",
      )[0],
    });
  } catch {
    /* Optional codecs are reported as absent. */
  }
}
function compressed(bytes) {
  const gzip = gzipSync(bytes, { level: 9 }),
    brotli = brotliCompressSync(bytes, {
      params: { [constants.BROTLI_PARAM_QUALITY]: 11 },
    });
  assert.deepEqual(gunzipSync(gzip), bytes);
  assert.deepEqual(brotliDecompressSync(brotli), bytes);
  const result = {
    rawBytes: bytes.length,
    gzip9: gzip.length,
    brotli11: brotli.length,
  };
  for (const codec of external) {
    const directory = mkdtempSync(join(tmpdir(), "bne-codec-"));
    try {
      const input = join(directory, "input"),
        packedPath = join(
          directory,
          codec.name === "xz" ? "packed.xz" : "packed.zst",
        );
      writeFileSync(input, bytes);
      const packed = execFileSync(codec.name, [...codec.args, input], {
        maxBuffer: 16 * 1024 * 1024,
        timeout: 30000,
      });
      writeFileSync(packedPath, packed);
      assert.deepEqual(
        execFileSync(codec.name, ["-d", "-c", packedPath], {
          maxBuffer: 16 * 1024 * 1024,
          timeout: 30000,
        }),
        bytes,
      );
      result[codec.name] = packed.length;
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  }
  return result;
}
function sections(bytes) {
  let at = 8;
  const result = [];
  const leb = () => {
    let n = 0,
      shift = 0,
      c;
    do {
      c = bytes[at++];
      n += (c & 127) * 2 ** shift;
      shift += 7;
    } while (c & 128);
    return n;
  };
  while (at < bytes.length) {
    const id = bytes[at++],
      length = leb();
    if (id === 10 || id === 11)
      result.push({
        section: id === 10 ? "code" : "data",
        ...compressed(bytes.subarray(at, at + length)),
      });
    at += length;
  }
  return result;
}
const fixtures = JSON.parse(
  await readFile("tests/parity.json", "utf8"),
).longGenerators;
async function verify(bytes) {
  const engine = await WasmEngine.load(bytes);
  let checked = 0;
  for (const fixture of fixtures) {
    const s = engine.create(fixture.settings),
      names = [];
    try {
      while (names.length < fixture.names.length) {
        const b = s.next(Math.min(32, fixture.names.length - names.length));
        names.push(...b.names);
        if (b.done) break;
      }
    } finally {
      s.dispose();
    }
    assert.deepEqual(names, fixture.names);
    checked += names.length;
  }
  assert.equal(engine.sessions, 0);
  return checked;
}
const records = [];
for (const candidate of candidates) {
  const frozenNames = await verify(candidate.bytes);
  records.push({
    name: candidate.name,
    sha256: digest(candidate.bytes),
    frozenNames,
    ...compressed(candidate.bytes),
    sections: sections(candidate.bytes),
  });
  console.error(`${candidate.name}: ${frozenNames} exact names verified`);
  global.gc?.();
}
const directory = await mkdtemp(join(tmpdir(), "bne-compression-"));
process.env.BNE_DB_PATH = join(directory, "profiles.sqlite");
const server = await createServer({
  root: resolve("web"),
  configFile: resolve("web/vite.config.ts"),
  server: { host: "127.0.0.1", port: 0 },
  logLevel: "error",
  plugins: [
    {
      name: "audit-page",
      configureServer(s) {
        s.middlewares.use("/__audit", (_req, res) => {
          res.setHeader("Content-Type", "text/html");
          res.end("<!doctype html><title>Compression audit</title>");
        });
      },
    },
  ],
});
let browser;
const loadBefore = loadavg();
try {
  await server.listen();
  browser = await chromium.launch({
    headless: true,
    executablePath:
      process.env.CHROME_PATH ||
      "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  });
  const page = await browser.newPage();
  await page.goto(
    `http://127.0.0.1:${server.httpServer.address().port}/__audit`,
  );
  const timings = await page.evaluate(
    async ({ path, variants }) => {
      const { WasmEngine } = await import(path);
      const engines = await Promise.all(
        variants.map(async (v) =>
          WasmEngine.load(
            Uint8Array.from(atob(v.base64), (c) => c.charCodeAt(0)),
          ),
        ),
      );
      const take = (engine, settings, count) => {
        const s = engine.create(settings),
          names = [];
        try {
          while (names.length < count) {
            const b = s.next(Math.min(32, count - names.length));
            names.push(...b.names);
            if (b.done) break;
          }
          return names;
        } finally {
          s.dispose();
        }
      };
      const workloads = [
        { name: "24 names", count: 24, settings: {} },
        { name: "200 names", count: 200, settings: {} },
        { name: "1000 names", count: 1000, settings: {} },
        {
          name: "mixed moods, 200",
          count: 200,
          settings: { moodMix: { calm: 0.8, playful: 0.4 } },
        },
        {
          name: "long names, 200",
          count: 200,
          settings: { mood: "bold", length: 11 },
        },
      ];
      for (const w of workloads) {
        const samples = engines.map(() => []),
          seeds = [42, 7, 2025, 91, 123456],
          expected = new Map();
        for (const seed of seeds)
          expected.set(
            seed,
            JSON.stringify(take(engines[0], { ...w.settings, seed }, w.count)),
          );
        for (let warm = 0; warm < 3; warm++)
          for (const e of engines) take(e, w.settings, w.count);
        for (let trial = 0; trial < 18; trial++) {
          const seed = seeds[trial % seeds.length];
          for (let k = 0; k < engines.length; k++) {
            const i =
              trial % 2
                ? (trial - k + engines.length * 2) % engines.length
                : (k + trial) % engines.length;
            const t = performance.now(),
              names = take(engines[i], { ...w.settings, seed }, w.count);
            samples[i].push(performance.now() - t);
            if (JSON.stringify(names) !== expected.get(seed))
              throw Error(`Output mismatch: ${variants[i].name}`);
          }
        }
        w.samples = samples;
      }
      return workloads;
    },
    {
      path: "/@fs" + resolve("core/wasm-engine.ts"),
      variants: candidates.map((c) => ({
        name: c.name,
        base64: c.bytes.toString("base64"),
      })),
    },
  );
  const median = (a) => {
    const s = [...a].sort((a, b) => a - b);
    return (s[8] + s[9]) / 2;
  };
  const report = {
    measuredAt: new Date().toISOString(),
    currentCommit: git("rev-parse", "HEAD").toString().trim(),
    fixedBaselineCommit: git("rev-parse", "32c3f94").toString().trim(),
    original: { sha256: digest(original), ...compressed(original) },
    variants: records,
    environment: {
      cpu: cpus()[0].model,
      browser: await browser.version(),
      node: process.version,
      loadBefore,
      loadAfter: loadavg(),
      externalCodecs: external,
    },
    method: {
      encoding:
        "gzip level 9, Brotli quality 11, xz -9e, zstd --ultra -22; every compressed output is decompressed and compared byte-for-byte",
      scope:
        "Complete WASM including embedded rules and weights. JS adapter is unchanged. xz/zstd are comparisons only; no application decompressor is included or shipped.",
      parity:
        "Every variant must match all 30,000 frozen names before timing. Every timed output is checked outside its timed region.",
      timing:
        "18 paired wall-clock trials, five seeds, three warmups per workload, alternating/rotating variant order; create, generate, return through ABI, dispose. Single desktop machine, no CPU throttling; not phone/battery/UI or network measurements.",
    },
    timing: timings.map(({ samples, ...w }) => ({
      ...w,
      variants: samples.map((s, i) => ({
        name: candidates[i].name,
        medianMs: median(s),
        relativeToCurrent: median(samples[0]) / median(s),
        samplesMs: s,
      })),
    })),
  };
  const out =
    process.argv.find((a) => a.startsWith("--output="))?.slice(9) ||
    "docs/v2/wasm-compression-audit.json";
  await writeFile(out, JSON.stringify(report, null, 2) + "\n");
  console.log(out);
} finally {
  await browser?.close();
  await server.close();
  await rm(directory, { recursive: true, force: true });
}
