# Client-side name engine

The browser generates names in a Rust WebAssembly module, inside the existing lookup and analysis workers. No generation requests go to a server. SQLite profile storage, card rendering, fonts, palettes and local search history retain their existing behavior. Deployment is separate work.

## Boundary

`engine/src/` owns seeded proposal sampling, selection, mood scoring, learned priors, block filtering and reverse log probabilities. `core/wasm-engine.ts` owns loading, buffers, settings validation and search lifetimes. The lookup worker retains one active sequence and a 512-name replay window, so later pages continue directly and speculative domain checks can resume at their committed cursor. Older history or a reload reconstructs the sequence deterministically. Calls do bounded work and yield between batches so pause and replacement searches remain responsive.

The analysis worker uses the same WASM engine for judging and fitting. Nearby-spelling orchestration and the public pronunciation grammar stay in TypeScript. The 1.6 MB pronunciation dictionary remains separate and loads only when needed.

`core/generator.ts` remains the CLI/test reference implementation. Vite substitutes the WASM adapter in both browser workers; the build fails if the reference generator or its prior JSON reaches a production JavaScript chunk. UI vocabulary and sound-analysis data remain available to the renderer, while generation rules and learned weights are packed into the binary at compile time.

The seeded MT19937 sequence, floating-point operation order, engine ID and existing saved-search keys are preserved. WASM imports the browser's `Math.exp`, `Math.log`, and eight-decimal dial rounding to match JavaScript numeric behavior. No generation rules or learned weights are moved into those helpers.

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

The WASM runtime has no third-party Rust dependencies. Build-only dependencies are pinned in `engine/Cargo.lock`. Commit the Rust sources, `runtime.wasm`, generated `version.ts` and `artifact.json` together. Rebuilding also reads the canonical `core/constants.json` and `core/prior.json`.

Tests compare all moods, mixed moods, structural controls, arbitrary-size integer seeds, scores, probabilities, exhaustion, disposal and replay against the TypeScript engine. The three frozen 10,000-name fixtures must match exactly. Production-browser checks cover the stripped artifact, paging, mobile rendering, offline reload/generation/analysis and download-failure recovery. Existing Discover/Reverse and profile/swipe browser suites also pass.

## Optimization and measurements

The sampler uses direct indexes for bounded structural states, reuses proposal buffers, and caches available weights at its two shallowest trie levels. A cached weight is updated whenever its branch loses a proposal; the left-to-right sums and random draws stay unchanged.

Candidate selection computes an upper bound using the classifier's existing capped mood contribution. A priority queue evaluates the full classifier only when that candidate could be next. Exact scores and original proposal indexes determine final ordering. Numeric sound IDs and fixed counters replace per-word string counters; trigram scores stream without temporary arrays.

`core/engine-wire.ts` and `engine/src/value.rs` define the internal binary command/reply protocol. Runtime JSON parsing, general serialization, and Rust floating-point decimal formatting are absent from the artifact. Malformed messages return errors without corrupting the next operation. Compiled tables intern repeated strings and encode exact four-decimal values as scaled integers; values that do not round-trip exactly remain full 64-bit floats. The original learned table remains inside WASM. The binary exports `a`, `b`, `f`, `z`, and memory.

The build uses Rust's size-oriented `s` optimization with LTO. Ordinary tests and benchmarks verify the artifact fingerprint first, preventing stale-binary validation after a failed build.

Run `npm run benchmark:wasm -- --baseline=32c3f94 --trials=18 --record` to compare against the shipped WASM commit. That commit must exist in the local Git history. The harness fetches its exact binary and wrapper from Git, measures both engines in the same Chrome process with rotated execution order, and verifies every result against JavaScript. Each timed operation includes search creation, generation, ABI transfer and disposal. Retained paging includes setup and uses continuation in all engines; it does not compare replay against continuation.

[The performance report](wasm-performance.md) explains the measured result and target shortfall. `wasm-benchmark.json` compares to the original WASM; `wasm-benchmark-previous.json` separately compares to the first optimization pass. The reports contain every timing sample, paired bootstrap intervals, exact byte counts, binary hashes, compiler metadata and machine details. Startup is only a single observation from already-resident bytes; it is not a download benchmark. These are headless desktop Chrome measurements, not physical-phone, battery or end-to-end UI measurements.

The subsequent [lossless compression audit](wasm-compression-audit.md) tests five exact-output builds and four codecs. None reaches 100x; the smaller variants regress runtime, so the production binary remains unchanged.
