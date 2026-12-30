# Browser performance

[Try the release](https://govind-s-b.github.io/names-and-feelings/) · [Measurements](browser-benchmarks.json)

The baseline is [`976c59b`](https://github.com/Govind-S-B/names-and-feelings/tree/976c59b). Its built page matched the public version before rollout. Model weights, seeded sequences and rankings stayed the same. A change had to keep the results exact and stay below 5% regression on every tested median workload, Lighthouse category, peak generator memory and aggregate download budget. The percentages use the unrounded values.

All 188 comparisons passed. Some cover overlapping work, such as code already counted in the offline pack. All JavaScript including the service worker grew by 4.81%. The full offline pack shrank by 246,634 bytes.

The [first rollout](https://github.com/Govind-S-B/names-and-feelings/tree/49636aa) exposed an offline upgrade issue. This release fixes it and starts installation earlier. The navigation, Lighthouse, search, paging and browser memory tests were repeated on the final build. Both computation modules are unchanged from the first rollout.

## What people wait for

All times are medians in milliseconds. Search ends after the new board is ready and the browser has had a frame to display it. The action tests disable the service worker so background installation and cache reuse do not affect the comparison. The navigation tests below run with the worker enabled. The first search starts after the page loads in a fresh browser context on a simulated 10 Mbit/s connection with 50 ms latency. A warm search has the dictionary available.

| Operation | Pairs | Before | Release | Time change |
| --- | ---: | ---: | ---: | ---: |
| First exact search | 9 | 1,267.4 | 165 | −87.0% |
| First search needing correction | 6 | 1,309.9 | 588.2 | −55.1% |
| Warm search | 27 | 480.5 | 30.7 | −93.6% |
| 20 spelling suggestions | 45 | 70.3 | 5.2 | −92.6% |
| Compute the ten best fits | 115 | 444.6 | 3.1 | −99.3% |
| Append 24 cards to the DOM | 19 | 28.7 | 8 | −72.1% |
| Append through next frame | 19 | 39.5 | 28.3 | −28.4% |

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
| Initial board | 5.46 | 5.51 | +1.0% |
| After exact search | 7.91 | 6.39 | −19.3% |
| After corrected search | 8.18 | 7.89 | −3.6% |
| After growing a new board to 480 cards | 21.85 | 21.42 | −2.0% |

## Page loads

Both servers use gzip and ten minutes of HTTP caching. Each online test uses a simulated 10 Mbit/s connection and 50 ms latency. The tests alternate which build runs first, use identical seeds and split the trials between desktop and mobile viewports. Each pair starts in clean browser contexts. Repeat navigation waits for service worker activation, and the third navigation runs offline. Chrome ran 192 pairs at normal speed and 96 pairs with 4× CPU throttling. Within each set, each of 24 seeds appeared equally often on each viewport and with each build first. Times are in milliseconds.

| Load | First contentful paint | Largest contentful paint | First board frame | Fonts ready |
| --- | ---: | ---: | ---: | ---: |
| Cold | 180 → 96 | 304 → 300 | 306.7 → 301.9 | 467.7 → 457.2 |
| Repeat | 28 → 24 | 76 → 72 | 75.7 → 72.4 | 76 → 72.8 |
| Offline | 32 → 28 | 68 → 68 | 71.6 → 68 | 71.7 → 68 |
| Cold (4× CPU slowdown) | 232 → 164 | 420 → 416 | 415.9 → 413.9 | 550.6 → 424.8 |
| Repeat (4× CPU slowdown) | 76 → 74 | 188 → 180 | 183.3 → 177.6 | 192.1 → 185.6 |
| Offline (4× CPU slowdown) | 72 → 64 | 168 → 160 | 163.8 → 156.3 | 173.2 → 166.9 |

<details>
<summary>Desktop and mobile separately</summary>

| Viewport and CPU | Load | First paint | Largest paint | Board frame | Fonts ready |
| --- | --- | ---: | ---: | ---: | ---: |
| Desktop 1× | cold | 176 → 96 | 304 → 300 | 306.7 → 301.9 | 472.2 → 462.5 |
| Desktop 1× | repeat | 24 → 24 | 76 → 72 | 74.3 → 71.1 | 74.6 → 71.2 |
| Desktop 1× | offline | 28 → 28 | 68 → 68 | 70.9 → 67.4 | 71 → 67.5 |
| Mobile 1× | cold | 180 → 96 | 304 → 296 | 306.9 → 301.8 | 463.4 → 452.4 |
| Mobile 1× | repeat | 28 → 24 | 76 → 72 | 76.5 → 73.2 | 76.6 → 73.3 |
| Mobile 1× | offline | 32 → 28 | 70 → 68 | 71.9 → 68.9 | 71.9 → 68.9 |
| Desktop 4× | cold | 232 → 160 | 418 → 416 | 413.1 → 410.2 | 546.4 → 422.2 |
| Desktop 4× | repeat | 80 → 76 | 188 → 180 | 182 → 177.6 | 190.8 → 186.3 |
| Desktop 4× | offline | 68 → 60 | 164 → 160 | 161.1 → 154.3 | 169.3 → 166.2 |
| Mobile 4× | cold | 236 → 170 | 420 → 420 | 416.4 → 418.2 | 555.5 → 429.4 |
| Mobile 4× | repeat | 76 → 72 | 188 → 180 | 184.4 → 177 | 192.5 → 184.8 |
| Mobile 4× | offline | 76 → 74 | 168 → 162 | 164.7 → 159.4 | 173.8 → 167.8 |

</details>

One early layout slowed mobile offline first paint from 38 to 40 ms (+5.3%). Preloading the interface fonts helped offline but delayed repeat online first paint from 36 to 60 ms. We dropped that preload. The release opens browser storage while the hidden tabs load. Earlier trials showed that a 4 ms timing step could move a short median by over 5%. The final comparison therefore balances which board loads first on each screen and reports both viewports.

Cold cumulative layout shift went from 0.03231 to 0.00034 at normal CPU speed. These are lab medians on a single machine. Individual frames and network conditions vary.

### Lighthouse

Median mobile category scores across 14 paired Lighthouse 13.9.1 runs with default simulated throttling on local production previews.

| Category | Before | Release |
| --- | ---: | ---: |
| Performance | 98 | 99 |
| Accessibility | 100 | 100 |
| Best practices | 100 | 100 |
| SEO | 100 | 100 |

Lighthouse simulated first paint at 757 → 629 ms and largest paint at 2,257 → 2,264 ms. The page-load table above uses direct browser measurements. The simulations include a different mix of network and CPU throttling. The median change in simulated largest paint was +0.29%. In 3 of 14 runs it was at least 5% slower than the paired baseline. The 5% limit applies to medians, so the table cannot guarantee every single load stays within it.

## Download budgets

Gzipped bytes measured with the same compressor on each build. Some rows overlap. The shell includes the document, both workers, scripts, styles, icon and all WebAssembly. The complete pack adds the fonts and dictionary. These totals exclude headers and the service worker installer except where marked. The board row includes the interface, icon, generation worker and generator. It excludes the analysis worker and its separate module.

| Payload | Before | Release | Change |
| --- | ---: | ---: | ---: |
| Entry JS and CSS | 65,668 | 66,305 | +1.0% |
| Board UI and generator | 175,161 | 176,089 | +0.5% |
| All app JS including workers | 77,085 | 80,349 | +4.2% |
| All JS including the installer | 78,939 | 82,737 | +4.8% |
| All WebAssembly | 90,223 | 93,993 | +4.2% |
| Offline shell | 185,068 | 192,848 | +4.2% |
| Pronunciation dictionary | 781,317 | 587,517 | −24.8% |
| Fonts | 1,287,164 | 1,226,550 | −4.7% |
| Complete offline pack | 2,253,549 | 2,006,915 | −10.9% |

The analysis worker went from 9,907 to 12,520 bytes gzip, plus a 4,239-byte Blood module. The service worker installer grew from 1,854 to 2,388 bytes. The size limit applies to the aggregate payloads above. Only the generator executes on initial load. The service worker caches both modules for offline use. A spelling the generator understands skips the dictionary. For unsupported groups, the worker and pronunciation lookup can start together. Inlining the stylesheet removes one blocking request. Reverse, Saved, Settings and Docs preload in a separate fragment alongside the app. This cut the initial HTML from 17.4 to 12.4 kB gzip compared with putting everything in one document. In a first trial the larger document slowed repeat first paint under CPU throttling by 5.6%.

The build pins pako 2.1.0 for these estimates. It reproduces the original measurements and stays out of the website. Native gzip on the Node 24.24.0 runner gave different sizes from local Node 25.6.1. Cross-checking both builds with Node 24 gave 78,337 → 81,556 bytes for app JavaScript (+4.11%) and 187,716 → 195,449 bytes for the offline shell (+4.12%). Comparing one compressor’s baseline with the other’s output had incorrectly triggered the 5% guard. The public server chooses its own compression.

### Bytes transferred on a fresh board

An earlier installer failed the Lighthouse check. Median transfer weight rose from 191,202 to 285,332 bytes and simulated largest paint rose by 19.9%. The trace gave some card fonts zero transfer bytes when the service worker handled their requests. The server still sent them. We now record both the browser estimate and the server response bodies during each run.

| Median bytes | Before | Release | Change |
| --- | ---: | ---: | ---: |
| Lighthouse transfer weight | 191,202 | 192,131 | +0.5% |
| Server during the same Lighthouse runs | 351,123 | 337,121 | −4.0% |
| Server with 10 Mbit/s and 50 ms latency | 328,953 | 318,454 | −3.2% |

The last row uses a separate set of 14 cold mobile loads per build with the same seven boards twice in opposite order. The local server counted compressed response bodies including fonts and service worker requests. The earlier installer averaged 326,060 bytes against 324,277 for the baseline. The release averaged 313,794. It starts the installer while browser storage opens and reuses the cached page if its integrity check passes. That removed a duplicate HTML response of about 12.4 kB in this test. When the cached document is absent or stale the installer fetches a fresh copy and verifies it.

The Pages host can choose a different compression level. The build budgets and local measurements above compare like with like. The [asset verifier](../../web/scripts/verify-live-assets.mjs) compares delivered files with the build after decompression.


### Updating an existing offline pack

The old worker discarded the optional pack on version changes. The new installer checks for a complete previous pack and reuses 64 content-hashed files. Only six replacement fonts and the dictionary need fetching. Under a cold HTTP cache this moves **771,056 bytes instead of 1,814,067**, a 57.5% reduction in the optional download. These are gzip estimates for the fonts and dictionary alone. With a partial cache, the installer downloads zero optional files.

Chrome, Firefox and WebKit each ran four upgrades on one local origin. The [test](../../web/scripts/verify-offline-upgrade.mjs) checks partial and complete packs, then interrupts both dictionary and HTML downloads in separate trials. Failed installs keep the old pack usable. The retry results count downloads on the successful attempt only. After the upgrade the test disconnects the server and the browser, opens the board, checks a saved card and runs a fit. With a complete pack it also checks dictionary access and an offline refresh.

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

Use Node 24.12 or newer and Chrome. Place the baseline checkout at `../old` or adjust its path below. Build a clean checkout of each revision with `npm ci` and `npm run build`. Run `PREVIEW_PORT=4320 npm run preview:pages` on the old revision and `PREVIEW_PORT=4321 npm run preview:pages` on the release. Run these commands on the release, one at a time.

```sh
npm test
npm run test:wasm:browser
node --import tsx scripts/experiments/verify-analysis.mjs
node scripts/experiments/compare-blood.mjs
node web/scripts/verify-offline-upgrade.mjs ../old/web/dist
npm run benchmark:wasm -- --baseline=976c59b --trials=18
npm run benchmark:wasm -- --baseline=32c3f94 --trials=18
MAX_REGRESSION=5 TRIALS=192 npm run benchmark:pages -- http://127.0.0.1:4320/names-and-feelings/ http://127.0.0.1:4321/names-and-feelings/
RAW=1 MAX_REGRESSION=5 TRIALS=10 node web/scripts/benchmark-memory.mjs http://127.0.0.1:4320/names-and-feelings/ http://127.0.0.1:4321/names-and-feelings/
PHASE=startup CPU=4 MAX_REGRESSION=5 TRIALS=96 npm run benchmark:pages -- http://127.0.0.1:4320/names-and-feelings/ http://127.0.0.1:4321/names-and-feelings/
```

With the Playwright browser binaries installed, set `BROWSER=firefox` or `BROWSER=webkit` to repeat the offline upgrade there. To reproduce the isolated spelling test, run `node --import tsx scripts/experiments/spelling.mjs` with WABT on the path. The Lighthouse driver uses a temporary directory for its dependencies. Run it with both preview servers idle so unrelated visits do not affect the transfer counters.

```sh
lab=$(mktemp -d)
cp scripts/experiments/mobile-lighthouse.mjs "$lab/"
npm install --prefix "$lab" lighthouse@13.9.1 chrome-launcher@1.2.3 puppeteer-core@26.3.0
COUNT_BYTES=1 TRIALS=14 node "$lab/mobile-lighthouse.mjs" http://127.0.0.1:4320/names-and-feelings/ http://127.0.0.1:4321/names-and-feelings/
```

Set `RAW=1` on the memory and page benchmarks to include the paired samples. The page and memory benchmarks can enforce the `MAX_REGRESSION` limit. Tests ran on 29 December 2026 on an Apple M3 Pro, Node 25.6.1 and Chrome 156.0.8078.48. The production build needs neither the Rust nor the Blood compiler. [Build notes](client-wasm.md) cover rebuilding the modules.
