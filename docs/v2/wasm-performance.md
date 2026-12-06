# WASM performance against the shipped WASM engine

**The 100x faster / 100x smaller target was not reached.** This change preserves the generator and measures a 1.60–2.06x speedup, 25.9% fewer raw bytes, and 13.8% fewer Brotli bytes.

Measured 2026-12-06T23:22:25.204Z on Apple M3 Pro, headless Chrome 156.0.8078.48. The baseline is commit `32c3f94d88db004675402819acb0d62d3cdf674c`. Both binaries were measured together; the earlier JavaScript comparison is not the baseline.

## Execution time

Medians across 18 paired trials per workload, in milliseconds. Each trial creates a new search, generates real results, transfers them through the same ABI, and disposes of the search. No result cache is used.

| Workload | Shipped WASM | Optimized WASM | Speedup | 95% paired interval |
| --- | ---: | ---: | ---: | ---: |
| 24 names | 7.60 ms | 4.00 ms | 1.90x | 1.88–1.98x |
| 200 names | 55.85 ms | 29.70 ms | 1.88x | 1.86–1.90x |
| 1000 names | 304.60 ms | 170.50 ms | 1.79x | 1.74–1.80x |
| mixed moods, 200 names | 59.90 ms | 29.10 ms | 2.06x | 2.02–2.11x |
| long names, 200 names | 110.45 ms | 68.95 ms | 1.60x | 1.56–1.65x |
| 10 retained pages of 24 | 72.80 ms | 39.55 ms | 1.84x | 1.81–1.88x |

Both paging paths retain their generator. Setup and disposal are timed in both. These results do not mix the benefit of avoiding old-page replay with the benefit of optimizing this WASM engine.

## Module size

The complete binary still contains its generation rules and learned weights. They have not been moved into an uncounted side file. Wrapper/UI code is outside this module-size metric and was not optimized in this change.

| Encoding | Shipped WASM | Optimized WASM | Reduction |
| --- | ---: | ---: | ---: |
| Raw | 422,881 bytes | 313,488 bytes | 25.9% |
| gzip level 9 | 161,905 bytes | 134,020 bytes | 17.2% |
| Brotli quality 11 | 131,888 bytes | 113,733 bytes | 13.8% |

Both files were compressed with the same Node/zlib version and settings. These are exact artifact sizes, not measured network transfer times. The host must serve the corresponding encoding to realize the compressed transfer size.

WASM linear-memory high-water was 16,515,072 bytes in both engines after the complete workload suite; neither retained any live search sessions. This is WASM linear memory, not total browser-process memory.

## What changed

- Direct indexing replaces hash maps for bounded sampler states and blocklist edges.
- Scoring coefficients and per-token signatures are resolved once per search.
- Proposal buffers are reused; temporary trigram arrays, short-lived hash tables and redundant name strings were removed.
- A compact reader for generated tables replaces the general MessagePack decoder. UI-only constants and unused decoder dependencies were removed.
- Rust release builds use size-oriented `s` optimization with LTO. Faster `3` and smaller `z` builds were explored; `s` was chosen as the speed/size compromise. Binaryen provided little compressed-size benefit and was not added as a dependency.

## Measurement and validation

The harness cycles five seeds, rotates all six engine execution orders, and checks every timed result against JavaScript outside the timed region. It records individual samples, medians, p95, and a 95% interval from 4,000 paired bootstrap resamples. The interval describes variation within this run, not all devices or operating conditions. Other machine load and thermals were not controlled; load averages are recorded in the JSON. No other build/test job from this task ran during the final timing run.

All 216 tests pass, including the frozen 30,000-name sequences, all moods/structural controls, exact score and reverse-probability comparisons, exhaustion and retained paging. The production build and browser checks pass, including stripped packaging, offline reload/generation/analysis and download retry.

The initial-use observations in the JSON include compilation, instantiation, static data initialization and 24 names from already-resident bytes. Each is a single observation, so no reliable cold-start or network-speedup claim is made. Physical phones, battery usage, network latency and full UI responsiveness were not benchmarked.

## The 100x target

For the 1,000-name workload, 100x faster than the measured baseline means **3.046 ms**; the candidate measures **170.50 ms**. For module size, 100x smaller means **4,228.81 raw bytes** or **1,318.88 Brotli bytes**; the candidate is **313,488 raw bytes / 113,733 Brotli bytes**.

For context, the existing trigram scoring table alone is 21,952 bytes and compresses to roughly 13 KB with Brotli. This is an empirical observation with this codec, not a mathematical lower bound. The measurements do not establish that a 100x reduction is achievable while preserving the exact generator. Reducing candidate quality, dropping learned data, returning cached answers, or counting only a loader would change what is being compared.

## Reproduce

```sh
npm run benchmark:wasm -- --baseline=32c3f94 --trials=18 --record
```

The baseline commit must exist locally. Ordinary builds/tests use the checked-in artifact and need no Rust installation. Engine rebuilds use `npm run build:wasm`; the manifest records the Rust version, source/binary hashes and build settings.

See [all samples and environment metadata](wasm-benchmark.json) and [engine architecture/build notes](client-wasm.md).
