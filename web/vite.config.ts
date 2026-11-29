import { defineConfig } from "vite";
import { resolve } from "node:path";
import { wordReadingsPlugin } from "./server/word-readings";
import { studioShell as shell } from "./src/studio-shell";
export default defineConfig({
  base: "./",
  build: { target: "es2022", modulePreload: false },
  worker: { format: "es" },
  plugins: [
    wordReadingsPlugin(resolve(".cache/word-readings")),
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
