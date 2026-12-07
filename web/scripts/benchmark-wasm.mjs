import assert from "node:assert/strict";
import { build } from "esbuild";
import { createServer } from "vite";
import { chromium } from "playwright";
import { mkdtemp, rm, readFile, writeFile } from "node:fs/promises";
import { tmpdir, cpus, platform, arch, release, loadavg } from "node:os";
import { join, resolve } from "node:path";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { gzipSync, brotliCompressSync, constants } from "node:zlib";
const arg = (key, fallback) =>
  process.argv.find((s) => s.startsWith(key + "="))?.split("=")[1] ?? fallback;
const baselineRef = arg("--baseline", "32c3f94");
const trials = Number(arg("--trials", "18"));
assert.ok(Number.isSafeInteger(trials) && trials >= 5 && trials <= 100);
const git = (...args) =>
  execFileSync("git", args, { maxBuffer: 16 * 1024 * 1024 });
const baseline = git("show", `${baselineRef}:engine/runtime.wasm`);
const candidate = await readFile("engine/runtime.wasm");
const baselineSource = git(
  "show",
  `${baselineRef}:core/wasm-engine.ts`,
).toString();
const hash = (bytes) => createHash("sha256").update(bytes).digest("hex");
const sizes = (bytes) => ({
  sha256: hash(bytes),
  rawBytes: bytes.length,
  gzipBytes: gzipSync(bytes, { level: 9 }).length,
  brotliBytes: brotliCompressSync(bytes, {
    params: { [constants.BROTLI_PARAM_QUALITY]: 11 },
  }).length,
});
const directory = await mkdtemp(join(tmpdir(), "bne-wasm-bench-"));
process.env.BNE_DB_PATH = join(directory, "profiles.sqlite");
const baselinePlugin = [
  {
    name: "baseline-wrapper",
    setup(build) {
      build.onResolve({ filter: /^baseline-wrapper$/ }, () => ({
        path: "baseline-wrapper",
        namespace: "baseline",
      }));
      build.onLoad({ filter: /.*/, namespace: "baseline" }, () => ({
        contents: baselineSource,
        loader: "ts",
        resolveDir: resolve("core"),
      }));
    },
  },
];
const bundle = await build({
  stdin: {
    contents: `import {WasmEngine as BaselineEngine,NameStream as BaselineStream} from "baseline-wrapper";globalThis.BaselineEngine=BaselineEngine;globalThis.BaselineStream=BaselineStream;import {generate,MoodSpace} from ${JSON.stringify(resolve("core/generator.ts"))};globalThis.reference={generate,MoodSpace};`,
    resolveDir: process.cwd(),
  },
  plugins: baselinePlugin,
  bundle: true,
  write: false,
  minify: true,
  format: "iife",
  platform: "browser",
});
// Account for the complete minified JS adapter and its public validation data too.
const publicData = JSON.parse(await readFile("core/constants.json", "utf8"));
const publicKeys = [
  "moods",
  "feel",
  "front",
  "sound",
  "consonants",
  "vowels",
  "consonant_phones",
  "vowel_phones",
];
const publicConstants = {
  name: "public-engine-data",
  setup(build) {
    build.onLoad({ filter: /\/core\/constants\.json$/ }, () => ({
      contents: JSON.stringify(
        Object.fromEntries(publicKeys.map((k) => [k, publicData[k]])),
      ),
      loader: "json",
    }));
  },
};
const adapters = {};
for (const key of ["baseline", "candidate"]) {
  const output = await build({
    stdin: {
      contents:
        key === "baseline"
          ? 'export * from "baseline-wrapper";'
          : `export * from ${JSON.stringify(resolve("core/wasm-engine.ts"))};`,
      resolveDir: process.cwd(),
    },
    plugins: [...baselinePlugin, publicConstants],
    bundle: true,
    write: false,
    minify: true,
    format: "esm",
    platform: "browser",
  });
  adapters[key] = sizes(output.outputFiles[0].contents);
}
const enginePackage = Object.fromEntries(
  ["baseline", "candidate"].map((key) => [
    key,
    Object.fromEntries(
      ["rawBytes", "gzipBytes", "brotliBytes"].map((k) => [
        k,
        sizes(key === "baseline" ? baseline : candidate)[k] + adapters[key][k],
      ]),
    ),
  ]),
);
const benchmarkPlugin = {
  name: "benchmark-data",
  configureServer(server) {
    server.middlewares.use("/__benchmark", (req, res) => {
      if (req.url === "/baseline.wasm" || req.url === "/candidate.wasm") {
        res.setHeader("Content-Type", "application/wasm");
        res.end(req.url === "/baseline.wasm" ? baseline : candidate);
      } else {
        res.setHeader("Content-Type", "text/html");
        res.end("<!doctype html><title>Engine benchmark</title>");
      }
    });
  },
};
const server = await createServer({
  root: resolve("web"),
  configFile: resolve("web/vite.config.ts"),
  plugins: [benchmarkPlugin],
  server: { host: "127.0.0.1", port: 0 },
  logLevel: "error",
});
const median = (a) => {
  const s = [...a].sort((a, b) => a - b);
  return (s[Math.floor((s.length - 1) / 2)] + s[Math.floor(s.length / 2)]) / 2;
};
function distribution(samples) {
  const s = [...samples].sort((a, b) => a - b);
  return {
    medianMs: median(s),
    p95Ms: s[Math.ceil(0.95 * s.length) - 1],
    minMs: s[0],
    maxMs: s.at(-1),
    samplesMs: samples,
  };
}
function comparison(before, after) {
  // Resample paired trials, preserving shared workload and time-order effects.
  let seed = 9321;
  const rand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
  const ratios = [];
  for (let j = 0; j < 4000; j++) {
    const a = [],
      b = [];
    for (let i = 0; i < before.length; i++) {
      const k = Math.floor(rand() * before.length);
      a.push(before[k]);
      b.push(after[k]);
    }
    ratios.push(median(a) / median(b));
  }
  ratios.sort((a, b) => a - b);
  return {
    speedup: median(before) / median(after),
    pairedBootstrap95: [ratios[100], ratios[3899]],
  };
}
let browser;
const startLoad = loadavg();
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
    `http://127.0.0.1:${server.httpServer.address().port}/__benchmark`,
  );
  await page.addScriptTag({ content: bundle.outputFiles[0].text });
  const result = await page.evaluate(
    async ({ modulePath, trials }) => {
      const { WasmEngine, NameStream } = await import(modulePath);
      const bytes = await Promise.all(
        ["baseline", "candidate"].map((k) =>
          fetch(`/__benchmark/${k}.wasm`).then((r) => r.arrayBuffer()),
        ),
      );
      const engines = {};
      const firstUse = {};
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
      for (const [i, key] of ["baseline", "candidate"].entries()) {
        const t = performance.now();
        engines[key] = await (
          key === "baseline" ? BaselineEngine : WasmEngine
        ).load(bytes[i]);
        take(engines[key], {}, 24);
        firstUse[key] = performance.now() - t;
      }
      const workloads = [
        { name: "24 names", settings: {}, count: 24 },
        { name: "200 names", settings: {}, count: 200 },
        { name: "1000 names", settings: {}, count: 1000 },
        {
          name: "mixed moods, 200 names",
          settings: { moodMix: { calm: 0.8, playful: 0.4, future: 0.2 } },
          count: 200,
        },
        {
          name: "long names, 200 names",
          settings: { length: 11, mood: "bold" },
          count: 200,
        },
        {
          name: "10 retained pages of 24",
          settings: {},
          count: 240,
          paging: true,
        },
      ];
      const run = (key, w) => {
        if (!w.paging)
          return key === "javascript"
            ? reference.generate(w.settings, w.count)
            : take(engines[key], w.settings, w.count);
        const names = [];
        if (key === "javascript") {
          const s = new reference.MoodSpace(w.settings);
          try {
            const it = s.names();
            for (let i = 0; i < w.count; i++) {
              const n = it.next();
              if (n.done) break;
              names.push(n.value);
            }
          } finally {
            s.dispose();
          }
        } else {
          const s = new (key === "baseline" ? BaselineStream : NameStream)(
            engines[key],
          );
          try {
            s.configure(w.settings);
            for (let i = 0; i < w.count; i++) {
              let n;
              do {
                n = s.read(i);
              } while (n.pending);
              if (n.done) break;
              names.push(n.value);
            }
          } finally {
            s.dispose();
          }
        }
        return names;
      };
      const results = [];
      const seeds = [42, 7, 2025, 91, 123456];
      const order = ["baseline", "candidate", "javascript"];
      for (const w of workloads) {
        const samples = Object.fromEntries(order.map((k) => [k, []]));
        const expected = new Map();
        for (const seed of seeds) {
          const config = { ...w, settings: { ...w.settings, seed } };
          const referenceNames = JSON.stringify(run("javascript", config));
          for (const key of order)
            if (JSON.stringify(run(key, config)) !== referenceNames)
              throw Error(`Output mismatch: ${key} ${w.name} seed ${seed}`);
          expected.set(seed, referenceNames);
        }
        for (let i = 0; i < 3; i++) for (const key of order) run(key, w);
        for (let i = 0; i < trials; i++) {
          const seed = seeds[i % seeds.length],
            config = { ...w, settings: { ...w.settings, seed } };
          // All six orders recur so each engine occupies each timing position equally.
          const permutations = [
            [0, 1, 2],
            [2, 0, 1],
            [1, 2, 0],
            [2, 1, 0],
            [0, 2, 1],
            [1, 0, 2],
          ];
          for (const index of permutations[i % 6]) {
            const key = order[index],
              t = performance.now(),
              actual = run(key, config);
            samples[key].push(performance.now() - t);
            if (JSON.stringify(actual) !== expected.get(seed))
              throw Error(`Timed output mismatch: ${key}`);
          }
        }
        results.push({ ...w, seeds, samples });
      }
      const memory = {};
      for (const key of ["baseline", "candidate"]) {
        const e = engines[key],
          high = e.memoryBytes;
        for (let seed = 0; seed < 20; seed++) take(e, { seed }, 24);
        if (e.sessions !== 0 || e.memoryBytes > high * 1.2)
          throw Error(`Session leak: ${key}`);
        memory[key] = {
          linearMemoryHighWaterBytes: e.memoryBytes,
          liveSessions: e.sessions,
        };
      }
      return { firstUseFromResidentBytesMs: firstUse, results, memory };
    },
    { modulePath: "/@fs" + resolve("core/wasm-engine.ts"), trials },
  );
  const binary = { baseline: sizes(baseline), candidate: sizes(candidate) };
  const reduction = Object.fromEntries(
    ["rawBytes", "gzipBytes", "brotliBytes"].map((k) => [
      k,
      {
        factor: binary.baseline[k] / binary.candidate[k],
        percent: 100 * (1 - binary.candidate[k] / binary.baseline[k]),
      },
    ]),
  );
  const report = {
    measuredAt: new Date().toISOString(),
    baselineCommit: git("rev-parse", baselineRef).toString().trim(),
    baselineAdapterHash: hash(baselineSource),
    candidateBuild: JSON.parse(await readFile("engine/artifact.json", "utf8")),
    candidateSourceHash: JSON.parse(
      await readFile("engine/artifact.json", "utf8"),
    ).source,
    environment: {
      browser: await browser.version(),
      node: process.version,
      os: platform(),
      release: release(),
      arch: arch(),
      cpu: cpus()[0]?.model,
      logicalCPUs: cpus().length,
      loadAverageAtStart: startLoad,
      loadAverageAtEnd: loadavg(),
      mode: "Headless desktop Chrome, no CPU throttling; not a phone or battery measurement",
    },
    method: {
      trialsPerWorkload: trials,
      warmups: 3,
      seeds: [42, 7, 2025, 91, 123456],
      clock: "performance.now; wall-clock milliseconds",
      order: "rotating all six execution orders",
      timed:
        "create/configure, generate, transfer results through WASM ABI, dispose; no result cache",
      paging:
        "retained iterator in all three engines; setup and disposal included",
      correctness:
        "every timed result checked against JavaScript outside timed region",
      confidence:
        "4000 paired bootstrap resamples; 95% interval for ratio of medians; single-machine run",
      packageSize:
        "WASM plus separately compressed minified adapter/validation bundle; public constants match the Vite projection; excludes UI, dictionary, fonts and worker orchestration",
      abi: "Each binary uses its own version of the wrapper; baseline JSON versus candidate binary protocol",
      compression:
        "gzip level 9, Brotli quality 11; same settings for both binaries",
      startup:
        "single first-use observation from resident bytes, includes compilation, instantiation, data init and 24 names; excludes network; not a cold-download benchmark",
    },
    binary,
    adapters,
    enginePackage,
    reduction,
    firstUseFromResidentBytesMs: result.firstUseFromResidentBytesMs,
    results: result.results.map(({ samples, ...w }) => ({
      ...w,
      baseline: distribution(samples.baseline),
      candidate: distribution(samples.candidate),
      javascript: distribution(samples.javascript),
      vsCurrentWasm: comparison(samples.baseline, samples.candidate),
      vsJavaScript: comparison(samples.javascript, samples.candidate),
    })),
    memory: result.memory,
  };
  console.log(JSON.stringify(report, null, 2));
  if (process.argv.includes("--record"))
    await writeFile(
      arg("--output", "docs/v2/wasm-benchmark.json"),
      JSON.stringify(report, null, 2) + "\n",
    );
} finally {
  await browser?.close();
  await server.close();
  await rm(directory, { recursive: true, force: true });
}
