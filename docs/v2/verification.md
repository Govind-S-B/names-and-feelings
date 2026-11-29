# Verification · 2026-11-28

- Full Node suite: **178 tests passed**. Includes inherited generator parity, deterministic pagination, pronunciation, cache identity, provider validation and resume contracts.
- v2 tests: **21 passed**, including reading/target consistency, every requested quality, neutral/unsupported LEX-ICON evidence, exact identity backup, separate variants, rejected invalid fonts/colors, expanded font assets, long-reference feedback, explicit negative overrides, word-specific structure and board-order invariance, light/dark direction, firm-cluster sound cues, and refresh of older taste vectors.
- Palette sweep: all ten-by-ten feeling pairs across 15 variations; **7,500 actual-hex role contrast checks passed**. Rechecked against the curated whole-palette library.
- TypeScript checking and production build completed. No new runtime package dependency.
- Browser workflow: 1280px desktop and 390px mobile. Default 24 identities, explicit 24→48→72 batches, scroll does not load, save/reload exact variants, font search/change, palette variation, name like/pass, optional rerank and original-order restore, interpretation round trip, backup, continuation and legacy/malformed import behavior.
- Automated accessibility: zero axe violations on the tested desktop board, mobile board and word-reading states. No page errors, horizontal overflow, or clipped color blocks in those checks. This is bounded automated coverage, not a complete accessibility certification.
- Font audit: **60 pairings / 62 families / 69 family-weight instances** loaded and rendered into five specimen sheets. All added files come from official Google Fonts delivery and include source URLs and licenses. Latin subsets are used; other scripts can fall back.

## Compact browsing UI

Reference: [Pinterest browsing screens on Banani](https://www.banani.co/references/apps/pinterest). The layout borrows narrow gutters, a visual-first board, compact feeling chips and bottom navigation on phones. Equal-size identity cards preserve comparison and row-wise reading order.

At 1280px the board uses five columns instead of three; its first row begins at 166px instead of 238px. The permanent sidebar and redundant explore heading are gone. Tune contains strengths, length and batch controls; availability and generation stay visible. The saved count now counts saved identities. Default batches remain 24, with explicit Load more.

Checked rendered layouts at 1280, 768, 390 and 320px using existing live-checked identity snapshots; no page overflow or offscreen Tune panel. The production browser workflow also checks keyboard dismissal and focus return, outside-click dismissal, setting preservation, saved counts, five desktop columns, existing data flows and accessibility. No name, palette, font or ranking algorithms changed in the layout pass.

Each identity card also has top-left font and palette cycle buttons. Fonts cycle through the ranked free library; palettes cycle through the compatible curated choices. The two controls change independently and preserve keyboard focus. Preview choices survive list rerenders and Load more for the session; hearting saves the exact combination. Saved originals remain separate when trying and saving another variant.

The core test checks independent changes, wraparound and immutable snapshots. The browser workflow checks inline changes, keyboard activation, focus, exact saves, detail previews, Load more, saved-card variants and reloads. Mobile controls are checked at 390 and 320px for overflow and separation from the heart.

## Availability is part of the evaluation

At the user's request, final browsing checks keep the **.com filter on throughout**. The deterministic workflow uses DNS/RDAP fixtures through the real worker and proves that registered candidates are excluded. `browser-verification.json` records its counts and assertions; fixture results are not live availability evidence.

`live-verification.json` records a separate run against real DNS and Verisign RDAP: four combinations (calm/playful, grounded/bold, crisp/airy, mystic/lyrical), **24 accepted names each, 96 total**, with no registration found at their stored check times. The final run used 101 RDAP and 167 DNS requests. Its current identity snapshots and check timestamps are in the JSON artifact. Name availability can change, and absence from RDAP is not trademark or purchase clearance.

The word and typography reviews are documented in `taste-review.md`. They are model-based critique, not human validation. No listener study, multilingual affect benchmark, or measured predictive accuracy for the preference seed is claimed.

## Artifacts and reproduction

- `browser-verification.json` and `screenshots/identity-board-{desktop,mobile}.png`
- `live-verification.json` and `screenshots/live-*.png`
- `font-verification.json`, `font-library-sources.json`, `font-sources.json`, `screenshots/fonts-*.png`

Run `npm test`, `npm run build`, and (with the app running) `npm run test:studio`. Run `npm run test:studio:live` explicitly for bounded live network checks. `BASE_URL` and `CHROME_PATH` configure browser scripts. `node web/scripts/render-font-library.mjs` verifies every type instance and refreshes the specimen sheets. `python3 scripts/fetch-font-library.py` refreshes the expanded font assets; it is a development utility, not part of runtime or install.

The new repository is private and has no deployment workflow. V1's tracked files and its preexisting untracked `readme-assets/` were preserved.


## Individual word design pass

The instant matcher now uses the word's sound sequence, visible shape and bounded lexical cues. A word is stable across board neighbours. The optional local Claude reading chooses only validated catalogue fonts/palettes and records its uncertainty; the model never generates contrast figures.

Seven new tests cover structure despite identical broad feelings, pronunciation sensitivity, meaning/sound tension with unchanged research projections, all catalogue role contrasts, validated/cached per-word readings, independent AI alternatives, cache corruption, concurrency and same-origin rejection. The full suite totals 178 tests.

The browser model-response fixture checks saved snapshots, manual cycling, a save during a pending reading, exact metadata on saved alternatives, reload, and unchanged state after failure. Its report is `word-reading-verification.json`; it makes no model calls. The main browser suite retains zero axe violations and no overflow/errors with .com filtering enabled.

`word-design-review.json` and `screenshots/word-design-*.png` record 24 actual Claude readings on previously live-filtered names. Registry evidence is preserved with its original timestamp, not presented as a new availability check. Reviews are model opinions, not a calibrated benchmark. Runtime AI is opt-in and local-development-only; production builds preserve the offline fallback.
