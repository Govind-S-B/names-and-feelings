# WASM performance against the fixed original WASM baseline

**The 100x faster / 100x smaller target is still unmet.** The complete exact-output implementation is 1.89–2.56x faster than the original WASM across the tested workloads. The module has 53.7% fewer raw bytes and 42.2% fewer Brotli bytes. Counting the JS adapter as well, the Brotli reduction is 40.6%.

Measured 2026-12-07T04:51:58.303Z on Apple M3 Pro, headless Chrome 156.0.8078.48. The fixed original baseline is `32c3f94d88db004675402819acb0d62d3cdf674c`. A second, separate run compares against the immediately preceding optimization commit `7c0653b2dde282e63c381552d08444ac7aaf02a9`; its incremental gains are 1.17–1.33x. No baseline has been reset to claim the 100x target.

## Total gain from the original WASM

Medians over 18 paired trials per workload. Times include creating/configuring a new search, generating actual names, returning them through that version's ABI, and disposal. No result cache is used.

| Workload | Original WASM | Current WASM | Speedup | 95% paired interval |
| --- | ---: | ---: | ---: | ---: |
| 24 names | 7.50 ms | 3.20 ms | 2.34x | 2.34–2.48x |
| 200 names | 53.40 ms | 21.45 ms | 2.49x | 2.48–2.52x |
| 1000 names | 303.00 ms | 131.25 ms | 2.31x | 2.23–2.42x |
| mixed moods, 200 names | 58.55 ms | 22.90 ms | 2.56x | 2.53–2.59x |
| long names, 200 names | 109.55 ms | 57.85 ms | 1.89x | 1.83–1.98x |
| 10 retained pages of 24 | 76.95 ms | 31.40 ms | 2.45x | 2.37–2.56x |

Both paging paths retain their generator, and both include setup/disposal. The original wrapper is loaded from its Git commit, so the old JSON interface is measured against the new binary interface. Generation is not replaced by cached outputs.

## Incremental gain from the preceding optimization pass

This is a separate paired run. Absolute times differ with machine load and execution conditions; compare engines within each run.

| Workload | Previous pass | Current | Incremental speedup |
| --- | ---: | ---: | ---: |
| 24 names | 4.25 ms | 3.45 ms | 1.23x |
| 200 names | 29.40 ms | 22.15 ms | 1.33x |
| 1000 names | 160.15 ms | 123.90 ms | 1.29x |
| mixed moods, 200 names | 27.85 ms | 22.15 ms | 1.26x |
| long names, 200 names | 61.05 ms | 52.30 ms | 1.17x |
| 10 retained pages of 24 | 53.60 ms | 40.90 ms | 1.31x |

## Artifact size

All generation rules and learned data remain in WASM. The JS adapter contains loading, buffer handling, public settings validation and numeric helpers. Measurements include exact binary and minified adapter byte counts; gzip level 9 and Brotli quality 11 use the same Node/zlib implementation for both versions.

| Artifact / encoding | Original | Current | Reduction |
| --- | ---: | ---: | ---: |
| WASM, raw | 422,881 bytes | 195,999 bytes | 53.7% |
| WASM, Brotli | 131,888 bytes | 76,281 bytes | 42.2% |
| JS adapter, raw | 8,811 bytes | 10,537 bytes | -19.6% |
| JS adapter, Brotli | 3,399 bytes | 4,015 bytes | -18.1% |
| WASM + adapter, raw | 431,692 bytes | 206,536 bytes | 52.2% |
| WASM + adapter, Brotli | 135,287 bytes | 80,296 bytes | 40.6% |

Package sizes sum separately compressed WASM and a minified adapter/validation bundle. This accounts for the larger JS binary codec instead of hiding it. It excludes UI, worker orchestration, the optional dictionary and fonts; it is not a full-app transfer measurement. Network transfer savings require the host to serve compression.

WASM linear-memory high-water after the complete primary workload suite was **16,515,072 bytes in both versions**. Both had zero live search sessions after disposal. This does not measure total browser-process memory or the peak during arbitrary long searches.

## Structural changes

- Runtime JSON parsing/serialization and third-party runtime Rust dependencies were removed. A bounded binary codec transfers commands and replies.
- Decimal dial rounding uses the same JavaScript operation as the reference, removing Rust float-formatting code from the module.
- Compiled tables intern repeated strings. Numbers use smaller scaled integers only when they round-trip to the exact original double; other values remain full precision. No learned data was discarded.
- A priority queue starts from a mathematically valid score ceiling. Full classifier vectors and softmax are evaluated only when a candidate could be next. Exact scores and original proposal indexes retain the old ranking and tie order.
- Cached shallow sampler weights update as proposals are removed, preserving operation order and random draws.
- Numeric sound IDs and fixed-size counters remove string work and temporary allocations from pronunciation traits.

The generator still evaluates proposal batches and keeps a small fraction. Eliminating that selection process would change the generator. Direct conditional sampling was considered but is outside the current requirement to preserve exact names, order, scores and replay.

## Correctness and measurement limits

All **219 tests** pass, including the frozen **30,000-name** sequences, all moods and structural controls, exact scores and reverse probabilities, replay, exhaustion, and malformed binary messages. The production build and offline browser checks pass. Output preservation is verified by tests, not assumed from speed measurements.

Each timing run uses five seeds, three explicit warmup rounds in addition to correctness checks, and all six engine execution orders. Every timed result is compared to JavaScript outside the timed region. Each report contains 324 raw timing samples, p95 values and 95% paired bootstrap intervals from 4,000 resamples. The intervals describe variation within one run; they do not imply equally precise results on other devices or days. Machine load and thermals were not controlled; load averages are recorded. No other build/test job from this task ran during either final timing run.

Cold-download time, physical-phone speed, battery use and complete UI latency were not measured. The single first-use observations in the JSON start with resident bytes and include compilation/instantiation and the first 24 names; they are not reliable cold-start speedup estimates.

## Remaining distance to 100x

At the primary run's measured 1,000-name baseline, 100x faster means **3.030 ms**; current time is **131.25 ms**. For module size, the targets remain **4,228.81 raw bytes / 1,318.88 Brotli bytes**; the artifact is **195,999 raw bytes / 76,281 Brotli bytes**.

One original trigram table alone contains 21,952 bytes and compresses to roughly 13 KB with Brotli. That is an empirical codec result, not a mathematical impossibility proof. These experiments have not established a way to meet 100x while preserving the full generator. Changing names, training an approximate sampler, or removing scoring data requires a different correctness/quality evaluation. A smaller loader, a cache hit, or a reduced feature set must not be counted as meeting this target.

## Reproduce

```sh
npm run benchmark:wasm -- --baseline=32c3f94 --trials=18 --record
npm run benchmark:wasm -- --baseline=7c0653b --trials=18 --record --output=docs/v2/wasm-benchmark-previous.json
```

Both baseline commits must exist locally. Builds/tests use the checked-in artifact and require no Rust installation. `npm run build:wasm` rebuilds it; tests and benchmarks check its source/binary fingerprint first.

[Primary raw measurements](wasm-benchmark.json) · [Incremental measurements](wasm-benchmark-previous.json) · [Engine architecture](client-wasm.md)
