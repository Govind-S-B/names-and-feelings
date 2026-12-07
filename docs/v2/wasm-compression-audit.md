# Lossless WASM compression audit

**100x was not achieved.** All variants preserve the frozen generator output. None provides a large size reduction without a speed regression. The production engine remains the exact binary from `596db70`; no optimizer variant was promoted.

Measured 2026-12-07T05:14:13.223Z on Apple M3 Pro, Chrome 156.0.8078.48. The fixed original WASM baseline is `32c3f94d88db004675402819acb0d62d3cdf674c`. The current-build baseline is `596db70b343b12ab39617b4557ce0e387169b55c`.

## Exact artifact sizes

All sizes include the complete WASM code, rules and learned weights. Every compression result was decompressed and compared byte-for-byte. gzip uses level 9, Brotli quality 11, xz `-9e`, and Zstandard `--ultra -22`. xz/Zstandard are comparison formats; no custom browser decoder is shipped or included in those experimental compressed sizes.

| Build | Raw | gzip | Brotli | xz | Zstandard |
| --- | ---: | ---: | ---: | ---: | ---: |
| Original WASM | 422,881 | 161,905 | 131,888 | 128,464 | 140,196 |
| current | 195,999 | 90,071 | 76,281 | 74,512 | 81,449 |
| rust-z | 182,106 | 86,168 | 73,329 | 72,000 | 78,231 |
| rust-z-binaryen-oz | 166,744 | 84,490 | 71,961 | 70,892 | 76,761 |
| current-binaryen-o3 | 178,592 | 88,036 | 74,660 | 73,004 | 79,632 |
| current-binaryen-oz | 178,113 | 88,062 | 74,645 | 73,024 | 79,751 |

The smallest raw/Brotli build is `rust-z-binaryen-oz`: **166,744 bytes raw / 71,961 bytes Brotli**. That is **2.54x / 1.83x smaller** than the original WASM when comparing the same encoding. It saves 14.9% raw bytes and only 5.7% Brotli bytes versus the current implementation.

The JS adapter is unchanged at 4,015 Brotli bytes in the recorded adapter measurement. Including it, current WASM + adapter remains 80,296 Brotli bytes; the smallest experimental combination would be 75,976 bytes, a 5.4% reduction. These package figures exclude UI, fonts and the optional pronunciation dictionary, as in the prior engine report.

## Runtime cost

Medians in milliseconds over 18 paired trials per workload. Every timed output was checked against the current generator outside the timed region. The table compares builds in the same run; do not compare its absolute times to earlier runs with different machine load/thermal conditions.

| Workload | Current | Rust z | Rust z + Binaryen Oz | Current + Binaryen O3 | Current + Binaryen Oz |
| --- | ---: | ---: | ---: | ---: | ---: |
| 24 names | 4.50 | 5.20 | 6.00 | 4.90 | 5.00 |
| 200 names | 32.35 | 35.05 | 44.75 | 36.65 | 36.00 |
| 1000 names | 194.95 | 208.65 | 271.35 | 222.50 | 221.30 |
| mixed moods, 200 | 33.30 | 35.60 | 44.90 | 37.25 | 36.75 |
| long names, 200 | 77.70 | 83.50 | 105.10 | 87.65 | 86.70 |

The smallest build takes **33–39% longer** than current across these workloads. The other smaller builds are also slower in this run. The current implementation is retained because the additional compressed-byte savings are small relative to that regression.

## Preservation and limits

Each of the five builds matched all **30,000 frozen reference names**, for **150,000 verified comparisons**. The browser run records **450 timed samples** across five workloads, five variants and 18 trials, with three warmups, five seeds and rotating/alternating order. Times include setup, generation, result transfer and disposal. All sample values, hashes, sections, codec versions and load averages are in the JSON.

This is a single desktop Chrome experiment. Physical phones, battery, network latency and UI responsiveness were not measured. Compiler/post-optimizer transforms are evaluated with reference-output tests; those tests do not constitute an exhaustive proof over all possible settings. No new algorithm, reduced-precision scoring data, remote lookup, cache shortcut or smaller feature set is substituted.

## Why the target remains unmet

100x smaller than the fixed original artifact requires **4,228.81 raw bytes / 1,318.88 Brotli bytes**, including code and data. The best tested artifact is still roughly 39 times above the raw target and 55 times above the Brotli target.

The current module's **data section alone is 32,109 Brotli bytes**. One scoring table alone previously measured roughly 13 KB with Brotli. These are empirical compression results, not a mathematical lower bound or proof that every possible lossless encoding is impossible. They show that the tested general codecs and compiler transforms do not provide the requested reduction. The report does not claim completion of the 100x goal.

## Reproduce

`npm run audit:wasm:compression -- --output=/tmp/current-compression.json` checks the current binary and records codec sizes plus a current-only timing run. xz and zstd are optional installed tools; missing codecs are omitted. Rust is not needed for this current-only audit.

To recreate all variants, use a **clean disposable checkout** containing this script, Rust 1.100.1 with `wasm32-unknown-unknown`, and Binaryen 125. This regenerates then restores the checked-in artifact in that checkout:

```sh
cp engine/runtime.wasm /tmp/bne-current.wasm
CARGO_PROFILE_RELEASE_OPT_LEVEL=z npm run build:wasm
cp engine/runtime.wasm /tmp/bne-z.wasm
wasm-opt /tmp/bne-z.wasm -Oz --converge --enable-bulk-memory --enable-nontrapping-float-to-int --strip-debug -o /tmp/bne-z-oz.wasm
wasm-opt /tmp/bne-current.wasm -O3 --converge --enable-bulk-memory --enable-nontrapping-float-to-int --strip-debug -o /tmp/bne-s-o3.wasm
wasm-opt /tmp/bne-current.wasm -Oz --converge --enable-bulk-memory --enable-nontrapping-float-to-int --strip-debug -o /tmp/bne-s-oz.wasm
git restore engine/runtime.wasm engine/artifact.json engine/version.ts
npm run audit:wasm:compression -- \
  --variant=rust-z=/tmp/bne-z.wasm \
  --variant=rust-z-binaryen-oz=/tmp/bne-z-oz.wasm \
  --variant=current-binaryen-o3=/tmp/bne-s-o3.wasm \
  --variant=current-binaryen-oz=/tmp/bne-s-oz.wasm \
  --output=/tmp/full-compression-audit.json
```

[Raw evidence](wasm-compression-audit.json) · [Previous performance report](wasm-performance.md)
