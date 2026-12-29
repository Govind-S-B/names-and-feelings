# Browser performance

[Try the release](https://govind-s-b.github.io/names-and-feelings/) · [Measurements](browser-benchmarks.json)

The baseline is [`976c59b`](https://github.com/Govind-S-B/names-and-feelings/tree/976c59b). Its built page matched the public version before rollout. Model weights, seeded sequences and rankings stayed the same. A change had to keep the results exact and stay below 5% regression on every tested median workload, Lighthouse category, peak generator memory and aggregate download budget. The percentages use the unrounded values.

All 185 comparisons passed. Some cover overlapping work, such as code already counted in the offline pack. The largest increase was 4.72% for all JavaScript including the service worker. The full offline pack shrank by 246,678 bytes.

## What people wait for

All times are medians in milliseconds. Search ends after the new board is ready and the browser has had a frame to display it. The action tests disable the service worker so background installation and cache reuse do not affect the comparison. The navigation tests below run with the worker enabled. The first search starts after the page loads in a fresh browser context on a simulated 10 Mbit/s connection with 50 ms latency. A warm search has the dictionary available.

| Operation | Pairs | Before | Release | Time change |
| --- | ---: | ---: | ---: | ---: |
| First exact search | 9 | 1,280.8 | 169.3 | −86.8% |
| First search needing correction | 6 | 1,341.4 | 600.5 | −55.2% |
| Warm search | 27 | 539.2 | 30.3 | −94.4% |
| 20 spelling suggestions | 45 | 70.3 | 5.2 | −92.6% |
| Compute the ten best fits | 115 | 473.6 | 3.5 | −99.3% |
| Append 24 cards to the DOM | 19 | 32.7 | 8.8 | −73.1% |
| Append through next frame | 19 | 47.3 | 28.7 | −39.3% |

The paging test grows the board from 24 to 480 cards. It checks the names, identity IDs, saved state and preservation of the first card element. The parity run covers 15 moods, page sizes from 1 to 100, 2,328 cards and 1,150 ranked fit scores.

## Generator

Each revision uses its own WebAssembly binary and matching wrapper. Each workload rotates the two engines and a TypeScript reference through all six execution orders. Each gets three warmups, five fixed seeds and 18 timed trials. Both engines must reproduce the reference on every run.

| Workload | Before, ms | Release, ms | Time change | p95 before → release, ms |
| --- | ---: | ---: | ---: | ---: |
| 24 names | 3.05 | 1.8 | −41.0% | 3.4 → 2 |
| 200 names | 21.4 | 13.75 | −35.7% | 23.6 → 15 |
| 1000 names | 118.85 | 86.4 | −27.3% | 132.7 → 96.9 |
| mixed moods, 200 names | 21.5 | 13.2 | −38.6% | 22.4 → 13.9 |
| long names, 200 names | 49 | 31.65 | −35.4% | 58 → 35.7 |
| 10 retained pages of 24 | 27.6 | 17.85 | −35.3% | 30.4 → 18.9 |

Peak generator linear memory went from **15.75 to 4.38 MiB**. Both engines finished with zero open sessions. The optional Blood module uses a separate 448 KiB including its scratch area. These measurements cover WebAssembly memory only.

For comparison, the same six workloads ran **3.00× to 4.16×** as fast as the first WebAssembly generator in [`32c3f94`](https://github.com/Govind-S-B/names-and-feelings/tree/32c3f94). This separate run preserves the baseline in the [earlier report](wasm-performance.md).

### Retained browser memory

Ten paired desktop runs with garbage collection at each checkpoint. The totals include Chrome’s reported JavaScript heap in use, embedder heap and backing stores for the page and its dedicated workers. WebAssembly linear memory is tracked separately above. Neither measurement represents full browser process memory.

| Checkpoint | Before, MiB | Release, MiB | Change |
| --- | ---: | ---: | ---: |
| Initial board | 5.45 | 5.51 | +1.0% |
| After exact search | 7.9 | 6.38 | −19.2% |
| After corrected search | 8.17 | 7.89 | −3.5% |
| After growing a new board to 480 cards | 21.84 | 21.42 | −1.9% |

## Page loads

Both servers use gzip and ten minutes of HTTP caching. Each online test uses a simulated 10 Mbit/s connection and 50 ms latency. The tests alternate which build runs first, use identical seeds and split the trials between desktop and mobile viewports. Each pair starts in clean browser contexts. Repeat navigation waits for service worker activation, and the third navigation runs offline. Chrome ran 192 pairs at normal speed and 96 pairs with 4× CPU throttling. Within each set, each of 24 seeds appeared equally often on each viewport and with each build first. Times are in milliseconds.

| Load | First contentful paint | Largest contentful paint | First board frame | Fonts ready |
| --- | ---: | ---: | ---: | ---: |
| Cold | 176 → 94 | 304 → 296 | 304.8 → 301.1 | 465.1 → 457 |
| Repeat | 40 → 40 | 92 → 92 | 92.3 → 88.8 | 92.3 → 88.8 |
| Offline | 44 → 40 | 84 → 80 | 82.7 → 78.5 | 82.7 → 78.5 |
| Cold (4× CPU slowdown) | 228 → 152 | 388 → 384 | 385.9 → 381.8 | 546 → 537.6 |
| Repeat (4× CPU slowdown) | 68 → 60 | 164 → 160 | 161.3 → 154.8 | 167.7 → 161.9 |
| Offline (4× CPU slowdown) | 66 → 52 | 144 → 140 | 142.7 → 136.1 | 151.8 → 144.6 |

<details>
<summary>Desktop and mobile separately</summary>

| Viewport and CPU | Load | First paint | Largest paint | Board frame | Fonts ready |
| --- | --- | ---: | ---: | ---: | ---: |
| Desktop 1× | cold | 176 → 92 | 304 → 296 | 303.6 → 300.2 | 470.1 → 464 |
| Desktop 1× | repeat | 40 → 40 | 92 → 88 | 90.4 → 87.1 | 90.4 → 87.1 |
| Desktop 1× | offline | 40 → 40 | 80 → 76 | 79.7 → 74.5 | 79.7 → 74.6 |
| Mobile 1× | cold | 176 → 96 | 304 → 296 | 306 → 301.2 | 461 → 451.8 |
| Mobile 1× | repeat | 40 → 40 | 96 → 92 | 95.4 → 89.5 | 95.5 → 89.5 |
| Mobile 1× | offline | 44 → 44 | 84 → 84 | 86.1 → 82.8 | 86.2 → 82.8 |
| Desktop 4× | cold | 220 → 148 | 388 → 382 | 384.5 → 379.2 | 548.4 → 544.7 |
| Desktop 4× | repeat | 70 → 60 | 160 → 156 | 158.7 → 152.2 | 165.8 → 159.2 |
| Desktop 4× | offline | 60 → 52 | 144 → 140 | 140.4 → 134.2 | 150.2 → 144.8 |
| Mobile 4× | cold | 232 → 152 | 390 → 388 | 388.6 → 387.2 | 542.7 → 527.5 |
| Mobile 4× | repeat | 64 → 60 | 168 → 160 | 166 → 157.9 | 171.9 → 163.8 |
| Mobile 4× | offline | 72 → 58 | 148 → 140 | 145.7 → 137.3 | 155 → 144.5 |

</details>

One early layout slowed mobile offline first paint from 38 to 40 ms (+5.3%). Preloading the interface fonts helped offline but delayed repeat online first paint from 36 to 60 ms. We dropped that preload. The release opens browser storage while the hidden tabs load. Earlier trials showed that a 4 ms timing step could move a short median by over 5%. The final comparison therefore balances which board loads first on each screen and reports both viewports.

Cold cumulative layout shift went from 0.03230 to 0.00046 at normal CPU speed. These are lab medians on a single machine. Individual frames and network conditions vary.

### Lighthouse

Median mobile category scores across 7 paired Lighthouse 13.9.1 runs with default simulated throttling on local production previews.

| Category | Before | Release |
| --- | ---: | ---: |
| Performance | 98 | 99 |
| Accessibility | 100 | 100 |
| Best practices | 100 | 100 |
| SEO | 100 | 100 |

Lighthouse simulated first paint at 756 → 626 ms and largest paint at 2,255 → 2,265 ms. The page-load table above uses direct browser measurements. The simulations include a different mix of network and CPU throttling. Largest paint and interactive time both rose by 0.42% in the simulation. Two of the seven individual largest paints were more than 5% slower than their paired baselines. The 5% limit applies to medians, so the table cannot guarantee every single load stays within it.

## Download budgets

Gzipped bytes measured with the same compressor on each build. Some rows overlap. The shell includes the document, both workers, scripts, styles, icon and all WebAssembly. The complete pack adds the fonts and dictionary. These totals exclude headers and the service worker installer except where marked. The board row includes the interface, icon, generation worker and generator. It excludes the analysis worker and its separate module.

| Payload | Before | Release | Change |
| --- | ---: | ---: | ---: |
| Entry JS and CSS | 65,668 | 66,260 | +0.9% |
| Board UI and generator | 175,161 | 176,045 | +0.5% |
| All app JS including workers | 77,085 | 80,304 | +4.2% |
| All JS including the installer | 78,939 | 82,663 | +4.7% |
| All WebAssembly | 90,223 | 93,993 | +4.2% |
| Offline shell | 185,068 | 192,804 | +4.2% |
| Pronunciation dictionary | 781,317 | 587,517 | −24.8% |
| Fonts | 1,287,164 | 1,226,550 | −4.7% |
| Complete offline pack | 2,253,549 | 2,006,871 | −10.9% |

The analysis worker went from 9,907 to 12,520 bytes gzip, plus a 4,239-byte Blood module. The service worker installer grew from 1,854 to 2,359 bytes. The size limit applies to the aggregate payloads above. Only the generator executes on initial load. The service worker caches both modules for offline use. A spelling the generator understands skips the dictionary. For unsupported groups, the worker and pronunciation lookup can start together. Inlining the stylesheet removes one blocking request. Reverse, Saved, Settings and Docs preload in a separate fragment alongside the app. This cut the initial HTML from 17.4 to 12.4 kB gzip compared with putting everything in one document. In a first trial the larger document slowed repeat first paint under CPU throttling by 5.6%.

The build pins pako 2.1.0 for these estimates. It reproduces the original measurements and stays out of the website. Native gzip on the Node 24.24.0 runner gave different sizes from local Node 25.6.1. Cross-checking both builds with Node 24 gave 78,337 → 81,513 bytes for app JavaScript (+4.05%) and 187,716 → 195,406 bytes for the offline shell (+4.10%). Comparing one compressor’s baseline with the other’s output had incorrectly triggered the 5% guard. The public server chooses its own compression.

## How much did Blood help?

The search changes include better algorithms and less copying. To isolate the compiled loops, a [separate comparison](../../scripts/experiments/compare-blood.mjs) ran the same algorithms over the same packed arrays, with either [JavaScript](../../scripts/experiments/packed-js.mjs) or [Blood](../../engine/blood/main.blood) for each step. Both paths share the same model, host code, precision and ordering. Two Chrome sessions ran 15 seeded spellings each, with a warmup and four rotations per spelling. The complete outputs had to agree. Times below are medians across 120 comparisons, in milliseconds.

| Operation | Both steps in JS | Only step 1 in Blood | Only step 2 in Blood | Both in Blood | Change vs JS |
| --- | ---: | ---: | ---: | ---: | ---: |
| Fit all 1,331 settings | 1.95 | 1.6 | 1.8 | 1.4 | −28.2% |
| Suggest 20 spellings | 23.6 | 23.75 | 13.35 | 13.6 | −42.4% |

For fitting, step 1 computes token weights and step 2 combines them across matching spellings. Both contributed. For suggestions the columns isolate spelling scores (step 1) and beam search (step 2). Beam search accounted for nearly the entire gain. The spelling score runs in the same module and made little difference on its own. The controlled test uses different words from the end-to-end test.

## Other experiments and checks

- **Dictionary** lookups in Node fell from 13.01 to 4.16 ms per 4,096 hits, and 12.14 to 1.12 ms per 4,096 misses. Ten measured rounds followed two warmups. The old and new dictionaries returned the same readings.
- **Handwritten WebAssembly** took 0.621 ms for 25,600 [spelling scores](../../scripts/experiments/spelling.wat) in Node. Direct table access took 0.967 ms. With a difference of just 14 nanoseconds per word and a batched scorer already in Blood, the separate module stayed out.
- **Analysis** evaluates 64 dial combinations at a time and reuses the same scratch memory for suggestions. TypeScript handles user input and falls back to the original algorithms if the module cannot load.
- **Generation** stays in Rust. In a separate three-way Chrome run over 60 seeded configurations, four pages of 24 took 18.2 ms on the previous build, 13.85 ms with a Blood sampler and 11.3 ms on this release. The sampler prototype also raised peak memory from 17.06 to 18.63 MiB in that test. The release used 4.625 MiB. Those medians include session setup.
- **Memory** stopped an earlier candidate from shipping. Its growing prefix table briefly held both old and new allocations, reaching 18.31 MiB on the generator suite. Fixed blocks of 1,024 entries and a bit mask for terminal choices kept that peak down. Changing the random number loop had little effect and was left out.
- **Fidelity** checks cover three frozen sequences of 10,000 names, 39,930 scores from 30 full dial grids, 1,980 spelling suggestions, all 126,052 dictionary entries with alternate readings and rendered samples of all 70 fonts. Desktop and mobile checks include keyboard controls, accessibility, storage failure, reset and recovery.
- **Offline** checks cover updates from the old worker, a second deployment, a blocked analysis module and its retry. Firefox and WebKit also matched their respective baselines on seeded generation, exact and corrected searches, fits and suggestions. The offline pack, saved cards and offline reload worked in both. In Chrome, rendered cards at positions 1, 62, 240, 397 and 480 matched pixel for pixel at both 390 and 1,440 CSS pixels wide. All four secondary tabs opened offline. Domain checks used local fixtures. The board tests verify that omitting `checked` in a partial configuration respects the current opt-in and that explicitly enabling checks still works.

## Repeat the measurements

Run `node scripts/experiments/check-results.mjs` to check the archived measurements against the 5% limit without installing any dependencies. This checks the individual desktop and mobile medians as well as the combined ones. Earlier experiments and rejected prototypes are excluded. Repeating the measurements on different hardware can give different results.

Use Node 24.12 or newer and Chrome. Build a clean checkout of each revision with `npm ci` and `npm run build`. Run `PREVIEW_PORT=4320 npm run preview:pages` on the old revision and `PREVIEW_PORT=4321 npm run preview:pages` on the release. Run these commands on the release, one at a time.

```sh
npm test
npm run test:wasm:browser
node --import tsx scripts/experiments/verify-analysis.mjs
node scripts/experiments/compare-blood.mjs
npm run benchmark:wasm -- --baseline=976c59b --trials=18
npm run benchmark:wasm -- --baseline=32c3f94 --trials=18
MAX_REGRESSION=5 TRIALS=192 npm run benchmark:pages -- http://127.0.0.1:4320/names-and-feelings/ http://127.0.0.1:4321/names-and-feelings/
RAW=1 MAX_REGRESSION=5 TRIALS=10 node web/scripts/benchmark-memory.mjs http://127.0.0.1:4320/names-and-feelings/ http://127.0.0.1:4321/names-and-feelings/
PHASE=startup CPU=4 MAX_REGRESSION=5 TRIALS=96 npm run benchmark:pages -- http://127.0.0.1:4320/names-and-feelings/ http://127.0.0.1:4321/names-and-feelings/
```

To reproduce the isolated spelling test, run `node --import tsx scripts/experiments/spelling.mjs` with WABT on the path. The Lighthouse driver uses a temporary directory for its dependencies.

```sh
lab=$(mktemp -d)
cp scripts/experiments/mobile-lighthouse.mjs "$lab/"
npm install --prefix "$lab" lighthouse@13.9.1 chrome-launcher@1.2.3 puppeteer-core@26.3.0
TRIALS=7 node "$lab/mobile-lighthouse.mjs" http://127.0.0.1:4320/names-and-feelings/ http://127.0.0.1:4321/names-and-feelings/
```

Set `RAW=1` on the memory and page benchmarks to include the paired samples. The page and memory benchmarks can enforce the `MAX_REGRESSION` limit. Tests ran on 29 December 2026 on an Apple M3 Pro, Node 25.6.1 and Chrome 156.0.8078.48. The production build needs neither the Rust nor the Blood compiler. [Build notes](client-wasm.md) cover rebuilding the modules.
