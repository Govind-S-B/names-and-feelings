# Client-side name engine

The browser generates names and scores them in two WebAssembly modules inside web workers. Profiles and history stay in IndexedDB. Domain checks are optional and contact external DNS and registry providers when enabled. GitHub Pages serves the static app.

## Boundary

`engine/src/` owns seeded proposal sampling, selection, mood scoring, learned priors, block filtering and reverse log probabilities. `core/wasm-engine.ts` owns loading, buffers, settings validation and search lifetimes. The lookup worker retains one active sequence and a 512-name replay window, so later pages continue directly and speculative domain checks can resume at their committed cursor. Older history or a reload reconstructs the sequence deterministically. Calls do bounded work and yield between batches so pause and replacement searches remain responsive.

The analysis worker uses the generator model for judging and loads `engine/rank.wasm`, compiled from Blood, for dial fitting and nearby spellings. It evaluates 64 settings together on a shared graph, then reuses the same scratch space for the spelling beam. TypeScript keeps the public grammar, tie ordering and edit descriptions. Exact spelling fits work without a pronunciation download. The optional dictionary is [packed in 32-word blocks](../../data/README.md).

`core/generator.ts` remains the CLI/test reference implementation. Vite substitutes the WASM adapter in both browser workers. The build fails if the reference generator or its prior JSON reaches a production JavaScript chunk. UI vocabulary and sound-analysis data remain available to the renderer, while generation rules and learned weights are packed into the binary at compile time.

The seeded MT19937 sequence, floating-point operation order, engine ID and existing saved-search keys are preserved. WASM imports the browser's `Math.exp`, `Math.log`, and eight-decimal dial rounding to match JavaScript numeric behavior. No generation rules or learned weights are moved into those helpers.

## Packaging and offline behavior

Vite emits content-hashed filenames for `engine/runtime.wasm` and `engine/rank.wasm`. The stripped generator exports four command and buffer functions plus memory. The Blood module has no host imports. Both are downloadable client executables.

The production build inlines the stylesheet in the document and preloads Reverse, Saved, Settings and Docs as a separate static file while the browser opens IndexedDB. Development builds include these sections directly.

The service worker caches the app shell, the extra markup and both modules. It can reuse a fresh document for up to ten minutes. The installer starts alongside the first storage read. It reuses the page from the HTTP cache only when the browser verifies the exact build digest. Otherwise it requests and verifies a fresh copy. Offline reloads, generation, paging, exact fits and profile writes work after installation. Download the optional fonts and dictionary in Settings to make every reading available offline.

The [service worker](../../web/scripts/offline-worker.js) copies unchanged optional files from the previous cache. A complete pack with the same asset count and a dictionary gets replacement files during installation. A partial pack gets no extra downloads. The previous worker stays active if an update fails. Opening the offline pack again requests only files still missing.

The original analysis path handles a missing Blood module and retries on the next query. Resume retries a failed generator download.

A search releases its native allocations when replaced or disposed. WASM linear memory keeps its high-water allocation for reuse between searches. Very long sessions need more memory than a short board.

## Build and verification

Both compiled modules are checked in. The ordinary Node build verifies the source and binary fingerprints. See [the Blood build notes](../../engine/blood/README.md) to rebuild the analysis module.

To change the generator, install Rust with the `wasm32-unknown-unknown` target and run the following commands.

```sh
npm run build:wasm
npm run test:wasm
npm run build
npm run test:wasm:browser
```

The WASM runtime has no third-party Rust dependencies. Build-only dependencies are pinned in `engine/Cargo.lock`. Commit the Rust sources, `runtime.wasm`, generated `version.ts` and `artifact.json` together. Rebuilding also reads the canonical `core/constants.json` and `core/prior.json`.

Tests compare all moods, mixed moods, structural controls, arbitrary-size integer seeds, scores, probabilities, exhaustion, disposal and replay against the TypeScript engine. The three frozen 10,000-name fixtures must match exactly. Production-browser checks cover the stripped artifact, paging, mobile rendering, offline reload/generation/analysis and download-failure recovery. Existing Discover/Reverse and profile/swipe browser suites also pass.

## Optimization and measurements

The sampler reuses proposal buffers and caches weights in the two shallowest trie levels. It stores deeper prefixes in blocks of 1,024 nodes and packs terminal choices into a bit mask when they fit. A cached weight is updated whenever its branch loses a proposal. The left-to-right sums and random draws stay unchanged.

Candidate selection computes an upper bound using the existing cap on the classifier’s mood contribution. A priority queue evaluates the full classifier only for candidates that can still be selected. Exact scores and original proposal indexes determine the ordering. Bit masks track repeated sounds and trigram scores stream without temporary arrays.

`core/engine-wire.ts` and `engine/src/value.rs` define the internal binary command/reply protocol. Runtime JSON parsing, general serialization, and Rust floating-point decimal formatting are absent from the artifact. Malformed messages return errors without corrupting the next operation. Compiled tables intern repeated strings and encode exact four-decimal values as scaled integers. Values that do not round-trip exactly remain full 64-bit floats. The original learned table remains inside WASM. The binary exports `a`, `b`, `f`, `z`, and memory.

The build uses Rust's size-oriented `s` optimization with LTO. Ordinary tests and benchmarks verify the artifact fingerprint first, preventing stale-binary validation after a failed build.

[The browser performance report](browser-performance.md) covers the current release, its comparison with `976c59b`, and instructions to repeat the tests.

Earlier measurements are in [the first performance report](wasm-performance.md), `wasm-benchmark.json` and `wasm-benchmark-previous.json`.

The earlier [lossless compression audit](wasm-compression-audit.md) tested five exact-output builds and four codecs.
