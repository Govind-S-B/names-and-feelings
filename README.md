# Names and feelings · v2

A private brand identity workbench. Start with a combination of feelings, discover names, and browse each one as a complete color and type study. Heart a card to save its name, palette and font.

- **Feelings → names → feelings:** the same simultaneous qualities guide generation and describe a word. Inspect pronunciation, sound cues, conflicting associations, and your own interpretation; reuse the reading as a new search.
- **Names first, colors and fonts alongside:** a Pinterest-like board with 60 tagged font pairings across 62 free families, 32 whole-palette treatments with Coolors references, and calculated contrast for exported text/background roles. One current card layout, with a full-width color band. Moods establish the art direction; each name’s sounds and shape guide its palette and type. Font and palette editing lives in the detail view.
- **Your taste:** saved identities and explicit name likes/passes seed an optional local reranker. Apply it to generated or imported collections and restore discovery order any time.
- **Simple Tune, deeper Settings:** all 15 recipes, sharpness/weight/novelty, vowel groups, consonant openings, endings, seed, pagination and domain controls. Save a combination as a custom preset. The tuned sound inventory is inspectable; its learned coefficients are not user-adjustable settings.
- **Browse your way:** 24 names per batch by default. Optional load-on-scroll, with an explicit Load more button. Reloading or clicking the title starts a fresh mood configuration and seed; disable fresh reloads in Settings to reopen the last board.
- **History:** search prior configurations by mood, seed or a name you remember. Open their collected boards or rerun the exact settings. Saved identities retain their originating configuration.
- **Reverse:** fit a spelling and start a search. If the spelling cannot fit, choose a nearby spelling from the carousel. New searches check .com by default.
- **Discover:** add an optional reference name or leave the field blank and click Discover to use the current setup. Repeated Discover clicks refresh the seed while keeping the same setup; the first click after a configuration edit honors its seed. A spelling correction is shown when needed. Editing generation settings clears the reference; History keeps both search types with their settings and seeds.
- **Console & JSON:** browser `bne` commands and a built-in Docs page cover generation, reading, fit, spelling, ranking, history, presets, backup and cache. Export configuration JSON for `node dist/cli.mjs --config configuration.json`.
- **Keep your work:** collections, saved choices, ratings, and personal interpretations persist in this browser. Export backups; import CSVs, text lists, or current backups.

## Run locally

Node 24.12+:

```sh
npm ci
npm run dev -- --port 5188
```

Open <http://127.0.0.1:5188/>. Choose feelings and click Discover. The .com filter is enabled by default. Registry absence is shown as **possibly available**, never a guarantee of registration or trademark clearance.

```sh
npm test
npm run build
npm run test:studio
npm run test:workbench
# With the app running; reading/editing with browser networking disabled:
npm run test:offline
# Explicit live registry check across five 24-name batches:
npm run test:studio:live
```

`test:studio` expects the development server on port 5188 and installed Chrome. Set `BASE_URL` or `CHROME_PATH` to override. The older named browser scripts exercise the historical v1 UI, not this board. The CLI and existing generator/domain tests remain available.

## What the model knows

The earlier reference was **[LEX-ICON](https://github.com/jjhsnail0822/sound-symbolism)**. Its constructed-word method now appears as an attributed numerical sound projection with explicit coverage and neutral results. It is separate from our provisional ten-quality design model and from meaning/context. The engine does **not** claim to extract all emotions from an arbitrary word. Twenty reference names have independent blind Claude association notes. Instant local visual matching uses pronunciation, spelling and bounded lexical cues; it is a rough design hypothesis.

Font and color associations are design judgments. Contrast is calculated, taste is a small similarity model, and none of these are probabilities of human preference. The instant local path needs no LLM, API key, analytics, or remote font request. Domain checks contact the existing DNS/RDAP providers when enabled.

### Local and instant

Word readings, font/palette recommendations and taste ranking run entirely in the browser. No model account, runtime AI call or inference server is used. The matcher keeps each word's distinctive cues: breathy sounds, open vowels, liquids, stop rhythms, clusters and recognizable lexical echoes. A sparse visual brief keeps broad calm/round defaults from overwhelming those differences. Saved colors, fonts and association notes remain data; wordmarks are rebuilt with the current renderer. There is no old-look mode or historical rendering fallback.

The .com filter still uses DNS/registry requests. Local assets work offline once cached; the pronunciation dictionary is fetched from this app only when first needed. Supplied pronunciations work without the dictionary. These are editorial design rules, not measured human emotion predictions.

## Project notes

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

This is a separate private v2 repository. The v1 checkout and public app were left untouched. Documents outside `docs/v2/` and the retained legacy UI modules describe the inherited baseline; their screenshots, deployment instructions, and measurements are historical. This repo has CI checks and no publishing workflow.
