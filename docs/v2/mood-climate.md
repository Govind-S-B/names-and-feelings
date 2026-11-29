# Mood climate and word character

The brief now deliberately participates in visual identity. Changing from Calm + Playful to Future changes the available palette and type directions. Within that direction, the actual name determines the treatment. This supersedes the previous experiment that excluded search intent from visual selection.

## Runtime

- Each of the ten moods has a curated palette and type pool, recorded in `core/mood-directions.json`. Blends combine their compatible choices by normalized mood strength. Future has no reading serifs.
- The name contributes ordered vowels, onset and ending, stops and consonant clusters, liquids and nasals, repeated sounds and letters, angular letter shapes, and actual font glyph advances. Those cues affect type structure, tracking, scale, casing and palette. Every new card shares a full-width bottom color band occupying 27% of its height.
- Palette selection traverses a compatible range using the name's vowel contour. That connection to exact hue is an **editorial convention**, not a validated sound-to-color finding. Canvas tones move by less than 0.05 OKLab lightness; accent and support colors keep their curated values. Actual text/background contrast must pass 4.5:1.
- Generator configuration supplies the mood brief, while its realized name supplies the sound and letter features. Seed, result order, neighbors, domain status and quality score do not affect the identity. The LEX-ICON projections remain available as sound evidence; their social/semantic scales do not vote on colors.
- The same name, pronunciation and normalized brief keep the same treatment. Different moods may intentionally give that name different identities. Similar names can still share a visual family; there are no palette quotas, random/hash variety, or named exceptions.

The existing 60 free font pairs remain bundled locally. Compact glyph measurements are derived from `matching-pilot/font-metrics.json`; no new dependency or runtime model is needed. Reading and styling work offline. Registry and DNS checks remain the only generation-time network work.

## App and saved data

There is one current renderer and no appearance switch. The old heuristic and exemplar identity builders, exemplar catalog, alternate layout CSS, and appearance-preservation branches have been deleted. Collections use their own brief, independently of the current Explore controls.

Stored names, pronunciations, palettes, fonts, association notes and timestamps remain data. On reading storage or a current backup, wordmark presentation and identity keys are rebuilt by the current implementation; obsolete layout metadata is discarded. Duplicate saved appearances collapse to one identity. There is no version-specific fallback renderer. V1 shortlist JSON imports are no longer supported; current backups, CSV and text lists are supported.

Repeated mood captions are removed from new cards. There are no per-card cycling controls. The detail editor retains manual palette and font choices, and interpretation edits can change the visual direction without modifying a saved snapshot.

## Verification

The five live .com-filtered batches cover Calm + Playful, Grounded + Bold, Crisp + Airy, Mystic + Lyrical, and Future. `live-verification.json` records domain evidence. `app-look-review.json` and `screenshots/app-look-*-new.png` record the earlier climate review; `web/scripts/render-app-boards.mjs` renders those names with the current implementation, without making fresh domain claims.

Validation covers the current identity/state model, production build, actual browser saves and reloads, collection-specific moods for the same name, saved color/font choices, mobile containment, accessibility checks, and reading/editing with networking disabled. These verify software behavior; they do not prove subjective fit. Claude's build-time visual consultation is in `climate-curation.md`.

The version 6 image review is in `climate-visual-review.md`. Its two contrast concerns were measured: Bamilen's wordmark is 6.50:1 and Ryvolen's is 9.31:1; all five text/control role checks pass for each. The user subsequently preferred its full-width bottom color band, so version 7 applies that layout consistently. All saved items now use the same current layout. Mystic + Lyrical remains the most visually uniform of the reviewed boards.

Remaining limit: hue is art direction, and highly similar generated names can remain similar. The change is intended for appraisal in the app, not a claim of uniquely correct branding for every word.
