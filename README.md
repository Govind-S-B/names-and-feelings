# Names and feelings · v2

A private brand identity workbench. Start with a combination of feelings, discover names, and browse each one as a complete color and type study. Choose a destination profile, then like, dislike or save a card. Save is your shortlist, separate from liking.

- **Moods and sound character:** fifteen weighted recipes guide generation. Separate sound-analysis labels describe an existing name; inspect its pronunciation and sound cues, or use its fitted settings for a new search.
- **Names first, colors and fonts alongside:** a Pinterest-like board with 60 tagged font pairings across 62 free families, 32 whole-palette treatments with Coolors references, and calculated contrast for exported text/background roles. One current card layout, with a full-width color band. Moods establish the art direction; each name’s sounds and shape guide its palette and type. Font and palette editing lives in the detail view.
- **Simple Tune, deeper Settings:** all 15 recipes, sharpness/weight/novelty, vowel groups, consonant openings, endings, seed, pagination and domain controls. Save a combination as a custom preset. The tuned sound inventory is inspectable; its learned coefficients are not user-adjustable settings.
- **Profiles and card decisions:** one local user owns separate brand/project profiles. SQLite stores only currently liked, disliked or saved cards, using the existing full card snapshot. Browsing creates no card records. Clearing every status removes that row. Different design variants are separate cards.
- **Swipe mode:** beside Tune and in Settings. Scroll vertically to browse, swipe left to dislike or right to like, and use Save independently. The board shows icon controls over the artwork on hover or keyboard focus (always reachable on touch); swipe, Reverse and details retain buttons. Saved includes filters for Liked and Disliked.
- **Browse your way:** 24 names per batch by default. Optional load-on-scroll, with an explicit Load more button. Reloading or clicking the title starts a fresh mood configuration and seed; disable fresh reloads in Settings to reopen the last board.
- **History:** search prior configurations by mood, seed or a name you remember. Open their collected boards or rerun the exact settings. Saved names retain their originating configuration. History automatically keeps only the latest 100 searches.
- **Reverse:** fit a spelling and discover names. If the spelling cannot fit, choose a nearby spelling from the carousel. Submitting Reverse checks the reference’s .com automatically with a fresh lookup. Discovery checks .com by default.
- **Discover:** add an optional reference name or leave the field blank and click Discover to use the current setup. Every home Discover click refreshes the seed while keeping the same setup, including the first click after reload, configuration edits or history replay. Explicit configuration actions and history replay preserve their seeds. A spelling correction is shown when needed. Editing generation settings clears the reference; History keeps both discovery routes with their settings and seeds.
- **Console & JSON:** browser `bne` commands and a built-in Docs page cover generation, reading, fit, spelling, history, presets and cache. Export configuration JSON for `node dist/cli.mjs --config configuration.json`.
- **Keep your work:** search history, configurations, presets and browsing preferences stay in this browser. Profile decisions are stored in `.local/profiles.sqlite` on the local server. Existing browser saves transfer once automatically, then their local copies are removed. Browser reset does not touch shortlist cards. Delete a shortlist from Saved; deleting the last one leaves an empty selector until you create another.

## Run locally

Node 24.12+:

```sh
npm ci
npm run dev -- --port 5188
```

The same Vite process serves the local SQLite API; no additional install or database service is needed. `BNE_DB_PATH` optionally selects another SQLite file. This version has one local user and accepts localhost API requests only; authentication and deployment are deferred.

Open <http://127.0.0.1:5188/>. Choose feelings and click Discover. The .com filter is enabled by default. Registry absence is shown as **possibly available**, never a guarantee of registration or trademark clearance.

```sh
npm test
npm run build
npm run test:profiles # isolated server, database and browser
npm run test:studio
npm run test:workbench
# With the app running; reading/editing with browser networking disabled:
npm run test:offline
# Explicit live registry check across five 24-name batches:
npm run test:studio:live
```

`test:studio` expects the development server on port 5188 and installed Chrome. Set `BASE_URL` or `CHROME_PATH` to override. All browser test scripts target the current Studio. The CLI and generator/domain tests are also available.

## What the model knows

The earlier reference was **[LEX-ICON](https://github.com/jjhsnail0822/sound-symbolism)**. Its constructed-word method now appears as an attributed numerical sound projection with explicit coverage and neutral results. It is separate from our provisional ten-quality design model and from meaning/context. The engine does **not** claim to extract all emotions from an arbitrary word. Twenty reference names have independent blind Claude association notes. Instant local visual matching uses pronunciation, spelling and bounded lexical cues; it is a rough design hypothesis.

Font and color associations are design judgments. Contrast is calculated; design associations are not probabilities of human preference. The instant local path needs no LLM, API key, analytics, or remote font request. Domain checks contact the existing DNS/RDAP providers when enabled.

### Local and instant

Word readings and font/palette recommendations run entirely in the browser. No model account, runtime AI call or inference server is used. The matcher keeps each word's distinctive cues: breathy sounds, open vowels, liquids, stop rhythms, clusters and recognizable lexical echoes. A sparse visual brief keeps broad calm/round defaults from overwhelming those differences. Current identity snapshots retain their colors, fonts and wordmarks. Imports validate the current schema; older saved data, layouts and AI reading overrides are unsupported.

The .com filter still uses DNS/registry requests. Reading and design editing work offline once cached; profile writes need the local server and report failures without pretending to save. Local assets work offline once cached; the pronunciation dictionary is fetched from this app only when first needed. Supplied pronunciations work without the dictionary. These are editorial design rules, not measured human emotion predictions.

## Project notes

- [SQLite profiles and card state](docs/v2/sqlite-profiles.md)

- [Research and reference projects](docs/v2/research.md)
- [Current mood and word matching](docs/v2/mood-climate.md)
- [Earlier word-to-visual research](docs/v2/word-visual-research.md)
- [Settings, reverse lookup, history and console](docs/v2/workbench.md)
- [Architecture and preference model](docs/v2/architecture.md)
- [Blind taste reviews and decisions](docs/v2/taste-review.md)
- [Verification](docs/v2/verification.md)
- [Palette curation and sources](docs/v2/palette-curation.md)
- [Expanded font sources](docs/v2/font-library-sources.json) · [initial font sources](docs/v2/font-sources.json)
- [Rendered font specimens](docs/v2/screenshots/fonts-01.png)

This is a separate private v2 repository. The v1 checkout and public app were left untouched. Documents outside `docs/v2/` describe the inherited baseline; their screenshots, deployment instructions, and measurements are historical. The source tree contains only the current Studio UI. This repo has CI checks and no publishing workflow.
