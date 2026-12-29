// Run at the repo root. Both paths use the same accelerator wrapper, model,
// backing memory, tie handling and scratch layout. Timing excludes downloads,
// input generation, module setup and the comparison of the returned values.
import { chromium } from "playwright";
import { build } from "esbuild";
import { readFileSync } from "node:fs";
import { javascript } from "./packed-js.mjs";

const bundle = await build({
  stdin: {
    resolveDir: process.cwd(),
    contents: `
export { accelerator } from "./web/src/blood-rank";
export { WasmEngine } from "./core/wasm-engine";
export { parseSpelling, spellingPhoneSequence } from "./core/inverter";
export { installSearchKernel, suggest } from "./core/substitutions";
export { pronunciation } from "./core/pronunciation";
export { MOODS } from "./core/profile";
`,
  },
  bundle: true,
  write: false,
  format: "iife",
  globalName: "lab",
});
const files = ["engine/runtime.wasm", "engine/rank.wasm"].map((f) =>
  readFileSync(f, "base64"),
);
files.push(JSON.parse(readFileSync("core/prior.json")).trigram);
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage();
  await page.addScriptTag({
    content: bundle.outputFiles[0].text + "\n" + javascript.toString(),
  });
  const report = await page.evaluate(async (files) => {
    const [runtime, binary, bits] = files.map((v) =>
      Uint8Array.from(atob(v), (c) => c.charCodeAt(0)),
    );
    const engine = await lab.WasmEngine.load(runtime);
    const module = new WebAssembly.Module(binary);
    const variants = [];
    for (let mask = 0; mask < 4; mask++) {
      const native = new WebAssembly.Instance(module).exports;
      const js = javascript(native.memory);
      const impl = { memory: native.memory };
      for (const [name, bit] of [
        ["log_weights", 1],
        ["partition", 2],
        ["score", 1],
        ["beam", 2],
      ]) {
        impl[name] = mask & bit ? native[name] : js[name];
      }
      variants.push(lab.accelerator({ exports: impl }, engine, bits));
    }
    const inputs = Object.keys(lab.MOODS).map((mood, i) => {
      const session = engine.create({
        mood,
        length: 3 + (i % 12),
        seed: 97042 + i,
      });
      let name;
      try {
        const chunk = session.next(8);
        name = chunk.names.at(-1);
      } finally {
        session.dispose();
      }
      const parsed = lab.parseSpelling(name);
      return {
        parsed,
        name,
        reading: lab.pronunciation(
          lab.spellingPhoneSequence(parsed),
          "fixture",
        ),
      };
    });
    const orders = [
      [0, 1, 3, 2],
      [1, 2, 0, 3],
      [2, 3, 1, 0],
      [3, 0, 2, 1],
    ];
    const times = { fits: [], suggestions: [] };
    for (let round = -1; round < 4; round++) {
      for (const [i, input] of inputs.entries()) {
        const list = orders[(round + i + 4) % 4];
        for (const key of Object.keys(times)) {
          let expected;
          const row = [];
          for (const index of list) {
            const impl = variants[index];
            lab.installSearchKernel(impl.search);
            const t = performance.now();
            const out =
              key === "fits"
                ? impl.solve(input.parsed)
                : lab.suggest(input.reading, input.name, 20);
            row[index] = performance.now() - t;
            if (
              key === "fits"
                ? out?.length !== 1331
                : out?.results?.length !== 20
            )
              throw Error("Unexpected result size " + input.name);
            const result = JSON.stringify(out);
            if (expected && expected !== result)
              throw Error("Mismatch " + key + " " + input.name + " " + index);
            expected = result;
          }
          if (round >= 0) times[key].push(row);
        }
      }
    }
    return { times, seeds: inputs.length };
  }, files);
  console.log(
    JSON.stringify({
      chrome: browser.version(),
      units: "ms",
      order: {
        fits: ["JS", "Blood weights", "Blood partition", "both"],
        suggestions: ["JS", "Blood score", "Blood beam", "both"],
      },
      ...report,
    }),
  );
} finally {
  await browser.close();
}
