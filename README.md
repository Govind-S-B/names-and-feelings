# Name & feeling · v2

A private brand identity workbench. Start with a combination of feelings, discover names, and browse each one as a complete color and type study. Heart a card to save that exact identity.

- **Feelings → names → feelings:** the same simultaneous qualities guide generation and describe a word. Inspect pronunciation, sound cues, conflicting associations, and your own interpretation; reuse the reading as a new search.
- **Names first, colors and fonts alongside:** a Pinterest-like board with 60 tagged font pairings across 62 free families, 24 whole-palette treatments with Coolors references, and calculated contrast for exported text/background roles. Change the palette or pairing in a card’s details.
- **Your taste:** saved identities and explicit name likes/passes seed an optional local reranker. Apply it to generated or imported collections and restore discovery order any time.
- **A deliberate scroll:** 24 identities per batch by default, with 48/96 options and an explicit Load more button. Scrolling itself never generates or checks more names.
- **Keep your work:** collections, exact saved identities, ratings, and personal interpretations persist in this browser. Export backups; import v1 shortlists, v1 CSVs, text lists, or v2 backups.

## Run locally

Node 24.12+:

```sh
npm ci
npm run dev -- --port 5188
```

Open <http://127.0.0.1:5188/>. Choose feelings and Find identities. The .com filter is enabled by default; disable it for immediate local exploration. Registry absence is shown as **possibly available**, never a guarantee of registration or trademark clearance.

```sh
npm test
npm run build
npm run test:studio
# Explicit live registry check across four 24-name batches:
npm run test:studio:live
```

`test:studio` expects the development server on port 5188 and installed Chrome. Set `BASE_URL` or `CHROME_PATH` to override. The older named browser scripts exercise the historical v1 UI, not this board. The CLI and existing generator/domain tests remain available.

## What the model knows

The earlier reference was **[LEX-ICON](https://github.com/jjhsnail0822/sound-symbolism)**. Its constructed-word method now appears as an attributed numerical sound projection with explicit coverage and neutral results. It is separate from our provisional ten-quality design model and from meaning/context. The engine does **not** claim to extract all emotions from an arbitrary word. Only twenty reference names currently have independent, blind Claude association notes; other names clearly say when no meaning review exists.

Font and color associations are design judgments. Contrast is calculated, taste is a small similarity model, and none of these are probabilities of human preference. No runtime LLM, API key, analytics, or remote font request is required. Domain checks contact the existing DNS/RDAP providers when enabled. Data stays in browser storage unless you export it.

## Project notes

- [Research and reference projects](docs/v2/research.md)
- [Architecture and preference model](docs/v2/architecture.md)
- [Blind taste reviews and decisions](docs/v2/taste-review.md)
- [Verification](docs/v2/verification.md)
- [Palette curation and sources](docs/v2/palette-curation.md)
- [Expanded font sources](docs/v2/font-library-sources.json) · [initial font sources](docs/v2/font-sources.json)
- [Rendered font specimens](docs/v2/screenshots/fonts-01.png)

This is a separate private v2 repository. The v1 checkout and public app were left untouched. Documents outside `docs/v2/` and the retained legacy UI modules describe the inherited baseline; their screenshots, deployment instructions, and measurements are historical. This repo has CI checks and no publishing workflow.
