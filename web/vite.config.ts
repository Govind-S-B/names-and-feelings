import { wasmPlugin, spellingTableOffset } from "./wasm-plugin";
import { defineConfig } from "vite";
import { studioShell as shell } from "./src/studio-shell";
export default defineConfig({
  base: "./",
  define: { __SPELLING_TABLE__: String(spellingTableOffset()) },
  build: {
    minify: "terser",
    terserOptions: { module: true, compress: { passes: 2 }, format: { comments: false } },
    target: "es2022", modulePreload: false, sourcemap: false },
  worker: { format: "es", plugins: () => [wasmPlugin()] },
  plugins: [
    wasmPlugin(),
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
