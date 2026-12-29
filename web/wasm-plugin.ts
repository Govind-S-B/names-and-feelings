import type { Plugin } from "vite";
import { resolve, dirname } from "node:path";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
// Find the immutable spelling table in this exact engine build. Never assume a Rust layout.
export function spellingTableOffset() {
  const bytes = readFileSync(resolve(root, "engine/runtime.wasm"));
  const module = new WebAssembly.Module(bytes);
  const { memory } = new WebAssembly.Instance(module, {
    m: { e: Math.exp, l: Math.log, r: Math.round },
  }).exports;
  const table = Buffer.from(JSON.parse(readFileSync(resolve(root, "core/prior.json"), "utf8")).trigram, "base64");
  if (table.length !== 28 ** 3 || !(memory instanceof WebAssembly.Memory)) return -1;
  return Buffer.from(memory.buffer).indexOf(table);
}

export function wasmPlugin(): Plugin {
  return {
    name: "browser-engine",
    enforce: "pre",
    resolveId(source, importer) {
      if (!importer || !source.startsWith(".")) return;
      const target = resolve(dirname(importer.split("?")[0]), source).replace(
        /\.ts$/,
        "",
      );
      if (target === resolve(root, "core/generator"))
        return resolve(root, "web/src/browser-generator.ts");
      if (target === resolve(root, "core/font-metrics.json"))
        return "\0packed-metrics";
      if (target === resolve(root, "core/constants.json"))
        return "\0browser-constants";
    },
    generateBundle(_options, bundle) {
      for (const item of Object.values(bundle))
        if (item.type === "chunk") {
          for (const id of Object.keys(item.modules))
            if (/\/core\/(generator\.ts|prior\.json)$/.test(id))
              throw Error("Reference generator leaked into the browser bundle");
        }
    },
    load(id) {
      if (id === "\0packed-metrics") {
        const metrics: Record<string, {cap:number; glyphs: Record<string,number>}> =
          JSON.parse(readFileSync(resolve(root, "core/font-metrics.json"), "utf8"));
        const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
        // All advances are exact ten-thousandths. Store one code unit per glyph.
        const packed = Object.entries(metrics).map(([name, {cap, glyphs}]) => {
          if (Object.keys(glyphs).length !== letters.length) throw Error("Unexpected font alphabet");
          const widths = [...letters].map(letter => {
            const value = glyphs[letter], n = Math.round(value * 10000);
            if (n < 0 || n > 15000 || n / 10000 !== value) throw Error("Lossy font metrics");
            return String.fromCharCode(n + 256);
          }).join("");
          return [name, cap, widths];
        });
        return `export default Object.fromEntries(${JSON.stringify(packed)}.map(([id,cap,row])=>
          [id,{cap,glyphs:Object.fromEntries([..."${letters}"].map((letter,i)=>[letter,(row.charCodeAt(i)-256)/10000]))}]))`;
      }
      if (id !== "\0browser-constants") return;
      const data = JSON.parse(
        readFileSync(resolve(root, "core/constants.json"), "utf8"),
      );
      // UI and sound analysis use this public vocabulary; generator weights stay in WASM.
      const keys = [
        "moods",
        "feel",
        "front",
        "sound",
        "consonants",
        "vowels",
        "consonant_phones",
        "vowel_phones",
      ];
      return (
        "export default " +
        JSON.stringify(Object.fromEntries(keys.map((k) => [k, data[k]])))
      );
    },
  };
}
