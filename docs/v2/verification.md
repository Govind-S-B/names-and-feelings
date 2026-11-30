# Verification

The current app has one rendering path. The latest browser report checks the absence of the appearance switch, current rendering of saved choices, mobile color-band geometry, save/reload/import, and offline editing. Historical review notes below describe the earlier iterations, not retained compatibility requirements.

## Current-only cleanup

All 208 unit tests and the production build pass. Six isolated browser suites cover Discover, the board, workbench, details, Studio and offline design. Discover stays clickable while registry checks are pending; starting another search replaces the active request and retains the earlier history entry. Browser checks use DNS/RDAP fixtures and report no page errors or accessibility violations.

Generator blend and feeling-target paths, the retained v1 UI, saved AI reviews, identity repair and taste-vector migration have been removed. The app reads only its current version-3 storage format. Historical results below document previous builds.

## Current detail and reverse flow · 2026-11-29

All **193 Node tests passed**. The detail flow now fits the spelling first and, when it cannot fit, presents nearby spellings for selection. `test:detail` verifies both routes, keyboard and rapid carousel selection, Tune/search handoffs, .com checks on by default, offline fitting, desktop/mobile layout and zero axe violations or page errors. Domain checks use DNS/RDAP fixtures; these are workflow checks, not fresh availability claims.

The full Studio, workbench and offline browser workflows pass. Fresh random searches also enable .com filtering. Original configuration and interpretation remain preserved under disclosures; interpretation edits do not silently change the fitted spelling recipe. See `detail-verification.json` and `screenshots/detail-{exact,nearby}-{desktop,mobile}.png`.

## Workbench · 2026-11-29

All **190 Node tests passed**, together with TypeScript checking and the production build. The workbench browser workflow verifies nested settings, reusable generation presets, exact seed replay, saved search origins, reverse-to-search transfer, random title/reload behavior, optional scroll loading, offline startup and immediate pause/resume. A stale offline event after reconnect is ignored. Tested desktop and mobile views have no horizontal overflow, page errors or axe violations.

The established Studio workflow also passes save/edit/reload/import, collection-specific styling, continuation and registered-domain filtering through DNS/RDAP fixtures. Offline reading, styling and persistence pass with networking disabled. These are deterministic workflow checks, not fresh live availability claims. See `workbench-verification.json`, `browser-verification.json`, `offline-verification.json` and [the capability audit](workbench.md).

## Renderer cleanup · 2026-11-29

All **183 Node tests passed**, along with TypeScript checking, the production build, browser workflows and offline checks. Desktop and mobile screenshots show the single full-width color-band layout. Browser checks reported no page errors, horizontal overflow or axe violations. Saved choices retain their names, fonts and palettes while using current presentation; malformed imports leave the library intact.

## Earlier verification · 2026-11-28

- Full Node suite: **176 tests passed**. Includes inherited generator parity, deterministic pagination, pronunciation, cache identity, provider validation and resume contracts.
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


## Offline individual word design pass · 2026-11-29

The local matcher uses sound sequence, visible shape and bounded lexical cues. A word is stable across board neighbours. The inference endpoint and UI have been removed; existing saved review metadata remains readable.

Five word-design tests cover structure despite identical broad feelings, pronunciation sensitivity, meaning/sound tension with unchanged research projections, all catalogue role contrasts, independent alternatives in legacy snapshots, validation and collapse prevention on the 24-name calm/playful batch. The complete suite totals 176 tests.

`npm run test:offline` checks readings and font/palette editing with browser networking disabled, exact preservation of old saved snapshots, save/reload and zero AI/API requests. `offline-verification.json` records that result. The main studio workflow continues testing the .com filter, explicit Load more, independent cycles, hearts, imports, ranking, mobile and accessibility.

`offline-design-review.json` and `screenshots/offline-design-*.png` record local designs on 96 previously live-filtered names. The earlier `word-design-review.json`, `word-reading-verification.json` and `word-design-*.png` are historical AI-prototype evidence. Registry check timestamps are preserved; the renders do not claim fresh availability.

A fresh live Calm + Playful run also passed with the .com filter on: 24 accepted names after 24 RDAP and 45 DNS requests, 7 palette treatments and 11 font pairings, zero model readings and zero page errors. `offline-live-calm.json` and `screenshots/offline-live-calm-playful.png` record the evidence and actual check times. Reproduce with `LIVE_CALM_ONLY=1 npm run test:studio:live`.
