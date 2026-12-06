import type { Plugin } from "vite";
import { resolve, dirname } from "node:path";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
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
