import { build } from "esbuild";
import { createServer } from "vite";
import { chromium } from "playwright";
import { mkdtemp, rm, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { gzipSync, brotliCompressSync } from "node:zlib";
const directory = await mkdtemp(join(tmpdir(), "bne-wasm-bench-"));
process.env.BNE_DB_PATH = join(directory, "profiles.sqlite");
const source = resolve("core/generator.ts");
const bundle = await build({
  stdin: {
    contents: `import {generate} from ${JSON.stringify(source)};globalThis.referenceGenerate=generate;`,
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
  minify: true,
  format: "iife",
  platform: "browser",
});
const server = await createServer({
  root: resolve("web"),
  configFile: resolve("web/vite.config.ts"),
  server: { host: "127.0.0.1", port: 0 },
  logLevel: "error",
});
server.middlewares.use("/__benchmark", (_req, res) => {
  res.setHeader("Content-Type", "text/html");
  res.end("<!doctype html><title>Engine benchmark</title>");
});
let browser;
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
    async (modulePath) => {
      const { WasmEngine, NameStream } = await import(modulePath);
      const start = performance.now();
      const engine = await WasmEngine.load(
        fetch(
          "/@fs" +
            modulePath
              .replace("/core/wasm-engine.ts", "/engine/runtime.wasm")
              .replace("/@fs", ""),
        ),
      );
      const loadMs = performance.now() - start;
      const wasm = (count) => {
        const s = engine.create({}),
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
      const results = [];
      for (const count of [24, 200, 1000]) {
        const expected = referenceGenerate({}, count),
          actual = wasm(count);
        if (JSON.stringify(actual) !== JSON.stringify(expected))
          throw Error("WASM output changed");
        const js = [],
          native = [];
        for (let i = 0; i < 5; i++) {
          let t = performance.now();
          referenceGenerate({}, count);
          js.push(performance.now() - t);
          t = performance.now();
          wasm(count);
          native.push(performance.now() - t);
        }
        js.sort((a, b) => a - b);
        native.sort((a, b) => a - b);
        results.push({
          count,
          referenceMedianMs: js[2],
          wasmMedianMs: native[2],
          speedup: js[2] / native[2],
        });
      }
      const pages = 10,
        count = 24,
        expected = [];
      let t = performance.now();
      for (let page = 1; page <= pages; page++)
        expected.push(...referenceGenerate({}, count, page));
      const replayMs = performance.now() - t;
      const stream = new NameStream(engine);
      stream.configure({});
      const actual = [];
      t = performance.now();
      for (let i = 0; i < pages * count; i++) {
        let next;
        do {
          next = stream.read(i);
        } while (next.pending);
        actual.push(next.value);
      }
      const continuationMs = performance.now() - t;
      stream.dispose();
      if (JSON.stringify(actual) !== JSON.stringify(expected))
        throw Error("Continuation changed output");
      const memoryBytes = engine.memoryBytes;
      for (let i = 0; i < 20; i++) {
        const s = engine.create({ seed: i });
        s.next(24);
        s.dispose();
      }
      if (engine.sessions !== 0 || engine.memoryBytes > memoryBytes * 1.2)
        throw Error("Search memory was not reused");
      return {
        loadMs,
        results,
        pagination: {
          pages,
          count,
          replayMs,
          continuationMs,
          speedup: replayMs / continuationMs,
        },
        memoryBytes: engine.memoryBytes,
      };
    },
    "/@fs" + resolve("core/wasm-engine.ts"),
  );
  const bytes = await readFile("engine/runtime.wasm");
  const report = {
    browser: await browser.version(),
    environment: "Headless desktop Chrome; not a physical-phone measurement",
    binary: {
      bytes: bytes.length,
      gzipBytes: gzipSync(bytes).length,
      brotliBytes: brotliCompressSync(bytes).length,
    },
    ...result,
  };
  console.log(JSON.stringify(report, null, 2));
  if (process.argv.includes("--record"))
    await writeFile(
      "docs/v2/wasm-benchmark.json",
      JSON.stringify(report, null, 2) + "\n",
    );
} finally {
  await browser?.close();
  await server.close();
  await rm(directory, { recursive: true, force: true });
}
