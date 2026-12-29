import { wasmPlugin, spellingTableOffset } from "./wasm-plugin";
import { defineConfig } from "vite";
import { studioShell as shell, studioPanels } from "./src/studio-shell";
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
      name: "secondary-panels",
      apply: "build",
      buildStart() {
        this.emitFile({ type: "asset", name: "panels.html", source: studioPanels() });
      },
    },
    {
      name: "static-app-shell",
      transformIndexHtml(html, ctx) {
        // Keep the initial response small enough for the first network flight.
        // The other tabs load alongside the entry script.
        const panels = Object.values(ctx.bundle ?? {}).find(
          item => item.type === "asset" && item.names.includes("panels.html"),
        );
        if (panels) {
          html = html.replace("</head>",
            `<link rel="preload" as="fetch" crossorigin id="panels" href="./${panels.fileName}"></head>`);
        }
        return html.replace('<div id="app"></div>',
          `<div id="app">${shell(panels ? "" : undefined)}</div>`);
      },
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
