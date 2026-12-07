# SQLite snapshot compression

The complete database is **10.11–12.13× smaller** in the measured 1,000-card single-shortlist workloads. This is lossless storage compression, not a 10× speedup or a guarantee for every data distribution. Small or sparsely populated shortlists get less benefit.

## Complete-file measurements

Baseline: the unmodified `LibraryStore` from `a5c1c1c`, frozen in `tests/fixtures/library-store-v0.ts`. New format: compact decision rows and independent 128-card Brotli batches. Measurements include schema, profiles, snapshots and every index. Both databases are vacuumed and WAL-checkpointed equally; WAL is verified empty. The JSON report also includes allocated size before VACUUM.

| Workload | Before (bytes) | After (bytes) | Reduction factor |
| --- | ---: | ---: | ---: |
| 4 cards | 36,864 | 32,768 | 1.13× |
| 100 cards | 249,856 | 40,960 | 6.10× |
| 1,000 cards in search order | 2,236,416 | 184,320 | 12.13× |
| 1,000 interleaved search cards | 2,236,416 | 212,992 | 10.50× |
| 1,000 interleaved font/palette variants | 2,236,416 | 221,184 | 10.11× |
| 10 shortlists of 100 cards | 2,236,416 | 229,376 | 9.75× |

Fixtures use 1,000 distinct names generated across five moods, full sound/design values and originating configurations. Timestamps vary per card. The interleaved cases mix searches within each compressed batch. Edited variants include manual font/palette changes. There are no duplicate IDs within a shortlist, fake repeated snapshots or external uncounted dictionaries. All decoded cards are checked for exact deep equality with the JSON values received at the HTTP boundary. No browse-only rows are added.

The live four-card library is too small to realize 10× whole-file savings because SQLite has a fixed page/schema overhead. Compression also depends on repeated structure and metadata; unrelated custom payloads or many nearly empty profiles can reduce the ratio. Removed slots are reused, but blocks are not globally repacked after arbitrary deletions. File pages freed by deletions can be reused by SQLite; physical file shrinking requires VACUUM.

## Latency and tradeoffs

Measured on Apple M3 Pro, arm64, Node v25.6.1. Three trials per main scenario, with median timings; interactive insertion is one separate 1,000-card run. Generation is excluded. Measurements include input validation and SQLite work but exclude HTTP/UI transport.

| Operation | Before | After |
| --- | ---: | ---: |
| Read 1,000 interleaved cards | 7.08 ms | 7.78 ms |
| Import 1,000 interleaved cards | 66.67 ms | 90.83 ms |
| Update existing reaction, median | 0.14 ms | 0.86 ms |
| Insert one new card, median | 0.14 ms | 1.59 ms |
| Insert one new card, p95 | 0.33 ms | 2.85 ms |

Compression trades CPU for disk space. Reaction changes avoid recompressing unchanged snapshots, but still decode the relevant block to verify the complete card ID and supplied snapshot. New or modified cards recompress one bounded batch. This is acceptable local interaction latency in the measurement, but it is slower than plain JSON. No write-speed improvement is claimed. Deployment hardware and concurrent load have not been benchmarked.

## Reproduce and verify

```sh
npm run benchmark:library -- /tmp/bne-library-benchmark.json
npm test
npm run build
npm run test:profiles
```

The benchmark creates and deletes disposable databases; it never touches `.local/profiles.sqlite`. The frozen baseline is test/benchmark-only and is not imported by the app. Raw results: [sqlite-compression-benchmark.json](sqlite-compression-benchmark.json).

Verification covers exact migration of active/archived snapshots, separate users, different snapshots of the same ID, unchanged reaction payloads, restart and multiple connections, compact-key collision refusal, corrupted block handling, rollback on migration/write failures, bounded batches, slot reuse and cleanup. The existing HTTP and browser tests cover ownership, independent actions, saved filters, swipe, mobile layouts, archival and browser history retention.
