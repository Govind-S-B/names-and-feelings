# Web adapter

Run commands from the repository root: `npm ci`, `npm run dev`, `npm run build`.
Production output is `web/dist/`. `npm run preview:pages` serves it under the same
`/brand-name-explorer/` subpath as GitHub Pages.

Studio starts at `src/studio.ts`; `src/studio-shell.ts` supplies the static HTML
shell. Its views, analysis and lookup workers, IndexedDB adapter and fonts live
here. Algorithms and lookup scheduling are shared with the CLI.

See [the main README](../README.md), [architecture](../docs/v2/architecture.md),
[workbench](../docs/v2/workbench.md), and [verification](../docs/v2/verification.md).
