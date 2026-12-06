# Client-side name engine

The browser generates names in a Rust WebAssembly module, inside the existing lookup and analysis workers. No generation requests go to a server. SQLite profile storage, card rendering, fonts, palettes and local search history retain their existing behavior. Deployment is separate work.

## Boundary

`engine/src/` owns seeded proposal sampling, selection, mood scoring, learned priors, block filtering and reverse log probabilities. `core/wasm-engine.ts` owns loading, buffers, settings validation and search lifetimes. The lookup worker retains one active sequence and a 512-name replay window, so later pages continue directly and speculative domain checks can resume at their committed cursor. Older history or a reload reconstructs the sequence deterministically. Calls do bounded work and yield between batches so pause and replacement searches remain responsive.

The analysis worker uses the same WASM engine for judging and fitting. Nearby-spelling orchestration and the public pronunciation grammar stay in TypeScript. The 1.6 MB pronunciation dictionary remains separate and loads only when needed.

`core/generator.ts` remains the CLI/test reference implementation. Vite substitutes the WASM adapter in both browser workers; the build fails if the reference generator or its prior JSON reaches a production JavaScript chunk. UI vocabulary and sound-analysis data remain available to the renderer, while generation rules and learned weights are packed into the binary at compile time.

The seeded MT19937 sequence, floating-point operation order, engine ID and existing saved-search keys are preserved. WASM imports only the browser's `Math.exp` and `Math.log` for the same numeric behavior as the reference implementation.

## Packaging and offline behavior

The release artifact is `engine/runtime.wasm`. Vite emits a content-hashed filename. Release builds strip debug symbols, export only the four buffer/command functions plus memory, and publish no source maps. This reduces casual inspectability; it is still a downloadable client executable.

The service worker precaches the module and the app shell. Once installed, offline reload, generation, paging and judging work. An uncached module download failure is shown in the app and can be retried with Resume. Same-origin immutable assets ignore CORS-only `Vary` differences when looking up their cached bytes. Network domain checks and profile writes still need connectivity.

A search releases its native allocations when replaced or disposed. WASM linear memory keeps its high-water allocation for reuse; it does not shrink between searches. Very long sessions need more memory than a short board.

## Build and verification

The compiled artifact is checked in so ordinary `npm run dev`, `npm test` and `npm run build` do not require Rust. `npm run build` verifies a source/binary fingerprint before bundling.

To change the engine, install Rust with the `wasm32-unknown-unknown` target, then run:

```sh
npm run build:wasm
npm run test:wasm
npm run build
npm run test:wasm:browser
```

Cargo dependencies are pinned in `engine/Cargo.lock`. Commit the Rust sources, `runtime.wasm`, generated `version.ts` and `artifact.json` together. Rebuilding also reads the canonical `core/constants.json` and `core/prior.json`.

Tests compare all moods, mixed moods, structural controls, arbitrary-size integer seeds, scores, probabilities, exhaustion, disposal and replay against the TypeScript engine. The three frozen 10,000-name fixtures must match exactly. Production-browser checks cover the stripped artifact, paging, mobile rendering, offline reload/generation/analysis and download-failure recovery. Existing Discover/Reverse and profile/swipe browser suites also pass.

## Measurements

Run `npm run benchmark:wasm -- --record` for the reproducible Chrome benchmark. The captured desktop result is in `wasm-benchmark.json`: generation was about 2.4–2.7 times faster at 24/200/1,000 names, and ten sequential 24-name pages were about 13.6 times faster than recreating and replaying the reference generator for each page. The latter includes the benefit of retained continuation, not just WASM execution speed.

The binary is approximately 423 KB raw, 162 KB gzip and 132 KB Brotli. The measured WASM linear-memory high-water mark after the 1,000-name benchmark was about 16 MiB. Compression figures describe potential transfer size when the host serves that encoding; the local dev server may send the raw file. These are headless desktop Chrome measurements, not physical-phone or battery measurements, and do not establish a 100x improvement.
