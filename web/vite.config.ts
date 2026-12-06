import { wasmPlugin } from "./wasm-plugin";
import { defineConfig } from "vite";
import { studioShell as shell } from "./src/studio-shell";
import { libraryPlugin } from "../server/library-api";
export default defineConfig({
  base: "./",
  build: { target: "es2022", modulePreload: false, sourcemap: false },
  worker: { format: "es", plugins: () => [wasmPlugin()] },
  plugins: [
    wasmPlugin(),
    libraryPlugin(),
    {
      name: "static-app-shell",
      transformIndexHtml: (html) =>
        html.replace('<div id="app"></div>', `<div id="app">${shell()}</div>`),
    },
    {
      // Lazy UI imports have no CSS or chunk dependencies,
      // so Vite's preload helper has nothing to do; replace it with a pass-through.
      name: "no-preload-helper",
      enforce: "pre",
      load: (id) =>
        id === "\0vite/preload-helper.js"
          ? "export const __vitePreload = (load) => load();"
          : undefined,
    },
  ],
});
