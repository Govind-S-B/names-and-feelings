# Name & feeling · v2

A private brand identity workbench. Start with a combination of feelings, discover names, and browse each one as a complete color and type study. Heart a card to save that exact identity.

- **Feelings → names → feelings:** the same simultaneous qualities guide generation and describe a word. Inspect pronunciation, sound cues, conflicting associations, and your own interpretation; reuse the reading as a new search.
- **Names first, colors and fonts alongside:** a Pinterest-like board with 60 tagged font pairings across 62 free families, 32 whole-palette treatments with Coolors references, and calculated contrast for exported text/background roles. Cycle font and palette independently on each card. Each word gets its own visual reading; the search feelings only propose names.
- **Your taste:** saved identities and explicit name likes/passes seed an optional local reranker. Apply it to generated or imported collections and restore discovery order any time.
- **A deliberate scroll:** 24 identities per batch by default, with 48/96 options and an explicit Load more button. Scrolling itself never generates or checks more names.
- **Keep your work:** collections, exact saved identities, ratings, and personal interpretations persist in this browser. Export backups; import v1 shortlists, v1 CSVs, text lists, or v2 backups.

## Run locally

Node 24.12+:

```sh
npm ci
npm run dev -- --port 5188
```

Open <http://127.0.0.1:5188/>. Choose feelings and Explore. The .com filter is enabled by default. Registry absence is shown as **possibly available**, never a guarantee of registration or trademark clearance.

```sh
npm test
npm run build
npm run test:studio
# With the dev server running; mocked model, no model usage:
npm run test:word-readings
# Explicit live registry check across four 24-name batches:
npm run test:studio:live
```

`test:studio` expects the development server on port 5188 and installed Chrome. Set `BASE_URL` or `CHROME_PATH` to override. The older named browser scripts exercise the historical v1 UI, not this board. The CLI and existing generator/domain tests remain available.

## What the model knows

The earlier reference was **[LEX-ICON](https://github.com/jjhsnail0822/sound-symbolism)**. Its constructed-word method now appears as an attributed numerical sound projection with explicit coverage and neutral results. It is separate from our provisional ten-quality design model and from meaning/context. The engine does **not** claim to extract all emotions from an arbitrary word. Twenty reference names have independent blind Claude association notes. Instant local visual matching uses pronunciation, spelling and bounded lexical cues; it is a rough design hypothesis. Optional AI refinement can add a distinct reading and ranked visual choices for every checked name.

Font and color associations are design judgments. Contrast is calculated, taste is a small similarity model, and none of these are probabilities of human preference. The instant local path needs no LLM, API key, analytics, or remote font request. Domain checks contact the existing DNS/RDAP providers when enabled.

### Optional word-by-word AI refinement

With a signed-in local Claude Code CLI at `~/.local/bin/claude` (or `BNE_CLAUDE_PATH`), the development app offers **Refine words · AI** on results and generated collections. A click reads up to 24 names already accepted by the .com check. Claude receives only those names, their assumed pronunciations and the curated font/palette catalogues, without the search brief. It supplies qualities, concrete cues, uncertainty and three ranked alternatives for each visual component.

This uses your Claude account and model usage. Each batch has a $1.50 CLI budget cap and a two-minute timeout. No inference runs automatically. Exact word/pronunciation results are cached in ignored `.cache/word-readings/`; the prompt and catalogue version participate in cache identity. Saved identities, manual card previews and changes made while a request runs are preserved. Repeated clicks move through remaining eligible names. Open **Why this pairing?** for the interpretation.

The model has no tools, MCP connections or project access through this endpoint. The endpoint is local and same-origin; credentials never reach the browser. Name data is sent to the Claude provider only when requested. The static build does not include this endpoint and retains instant local matching; saved AI readings remain usable offline. The model's interpretations are not validated human perception data.

## Project notes

- [Research and reference projects](docs/v2/research.md)
- [Word-to-visual research and implementation](docs/v2/word-visual-research.md)
- [Architecture and preference model](docs/v2/architecture.md)
- [Blind taste reviews and decisions](docs/v2/taste-review.md)
- [Verification](docs/v2/verification.md)
- [Palette curation and sources](docs/v2/palette-curation.md)
- [Expanded font sources](docs/v2/font-library-sources.json) · [initial font sources](docs/v2/font-sources.json)
- [Rendered font specimens](docs/v2/screenshots/fonts-01.png)

This is a separate private v2 repository. The v1 checkout and public app were left untouched. Documents outside `docs/v2/` and the retained legacy UI modules describe the inherited baseline; their screenshots, deployment instructions, and measurements are historical. This repo has CI checks and no publishing workflow.
