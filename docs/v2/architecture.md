# Architecture

The name remains primary. `MoodMix` describes the generator presets; `FeelingMix` describes sound impressions, personal interpretations, palette roles, and type recommendations. Meaning and context remain a separate evidence layer instead of being silently collapsed into sound scores.

## Bidirectional flow

`core/profile.ts` defines fifteen tuned moods. The generator resolves all selected moods through one normalized weighted path for profile dials, character traits, signature penalties and learned scores. `mood` is a shorthand for a one-member mix, not a separate algorithm. Removed blend and feeling-target settings are rejected.

`core/feelings.ts` defines ten sound-impression labels, six sound axes and evidence cues. Reverse fitting estimates a generator recipe from spelling; sound-profile search maps the analysis weights into a mood mix. Neither recovers the unique seed or configuration that originally produced a word.

`core/reading.ts` chooses supplied ARPABET, a supplied syllable reading, dictionary pronunciation, then labelled English spelling fallback. `core/sound-evidence.ts` reports the separate LEX-ICON projection, coverage and unsupported sounds. `core/word-notes.ts` holds twenty attributed, provisional semantic reviews. Personal interpretations do not overwrite the original sound evidence. The versioned reading also retains firm cluster/onset/closure cues in the designed axes; the independent research projection remains unchanged.

## Complete identity snapshots

`core/identity.ts` combines name, pronunciation, feeling strengths, actual palette tokens, selected font pairing, variation and timestamp. Its id includes name, sounds, font and colors. Hearting saves the selected name, colors and font. Stored identities must have the current complete shape and a valid identity id. Reading a snapshot validates and clones it; missing fields and old review metadata are rejected. Different combinations of the same name can be saved independently. Fonts are referenced by a validated, curated pairing id.

The 60-pair library lives in `core/font-library.json`, with structural tags, provisional qualities, descriptions and paired body faces. `scripts/fetch-font-library.py` records official Google Fonts sources, downloads the Latin WOFF2 subsets and their licenses, and emits local CSS. There are 62 distinct families and 69 used family/weight instances.

`core/word-design.ts` retains sound sequence, clusters/closures, repetition, vowel shape, visible letter structure and bounded lexical associations instead of compressing every word to its ten broad qualities. Six type traits rank editorial structural ratings on the free font catalogue; actual OKLab lightness/chroma and a warmth heuristic contribute to whole-palette matching. Personal feeling edits apply as changes to the word's original reading. Coefficients are editorial hypotheses; the independent LEX-ICON projection is unchanged.

Board-neighbour reuse penalties are removed. The same word and pronunciation start with the same recommendation for a fixed search brief, regardless of neighbours or ordering. Similar words can legitimately share a treatment. Existing stored identities are never regenerated just because the design version changes.

The per-word color brief includes only salient structural cues. Broad round/calm defaults no longer enter every match; doubled stop letters and repeated stops contribute more bounce than sustained nasal sounds. Handwritten fonts need a stronger expressive cue. Typography and palette matching still use the complete curated libraries and actual role contrast checks.

All identity design is local. There is no saved AI-review format, review override, capability probe, model prompt, process runner or inference endpoint.

`core/palette-library.json` contains 32 complete treatments with Coolors source URLs, role colors, profiles and descriptions. `core/palette.ts` assigns readable text without darkening the decorative accent fill. Roles remain canvas, ink, accent, accentText, onAccent, support, onSupport. Contrast checks use actual hex values; all stored color choices must still pass. Palette variation holds the font constant.

The board shows one wordmark, a full-width two-color band and a heart. Domain evidence is compact and expanded in details. Font search, color values, contrast and reading evidence remain inspectable. The stylesheet replaces accumulated overrides; fixed card proportions remove the JavaScript masonry measurement loop.

## Preference seed

The taste reranker itself uses no neural model or LLM inference. `core/taste.ts` uses 41 features: six sound axes, length/shape features, and signed hashed spelling bigrams. Explicit positive and negative examples form separate centroids; the score compares distance to those centroids. Unrated names are never treated as negative. Current-version votes use their stored feature vectors directly. Other versions are rejected; there is no feature migration or recomputation path. A nearest-example explanation describes similarity, not causation or predicted probability.

Saving an identity supplies one positive name example per name/pronunciation. Explicit name feedback overrides that signal. `identityTaste` uses 75% name similarity, 17% RGB palette similarity, and 8% saved font frequency for unseen names. Those weights are hand-chosen initial priorities, not learned coefficients. Explicit passes rank below unseen names, even if a matching identity was saved. Exact saved identities rank first otherwise, followed by explicitly liked names. Colors/type remain informed by saved cards even when the name is explicitly passed. Unsave a card to remove those signals.

Sorting is optional, stable on ties, and leaves original collection order intact. New batches restore discovery order. Reset taste clears explicit name votes; the confirmation explains that saved identities remain positive examples until unsaved. The seed can overgeneralize with few examples, and centroid/RGB distances miss multimodal taste and perceptual color nuance.

## Browser and data

The active app is `studio-shell.ts`, `studio.ts`, `studio.css` and `studio-state.ts`. Vanilla TypeScript reuses the existing lookup worker and generator. A responsive CSS grid lays out equal-proportion cards. Default batches are 24; Settings controls batch size and optional loading on scroll. Collections initially display up to 60 already-collected cards, followed by Load more. With auto-load off, search batches require Load more or an explicit resume/continue action.

LocalStorage key `names-and-feelings.studio.v3` stores collections, exact identity snapshots, feedback and interpretations. Backups merge without replacing current collections; malformed input is rejected before mutation. Current backups, CSVs and text lists are supported; older application formats are rejected without conversion. Imported CSV availability is discarded as stale. Imported words without pronunciation get a labelled pending preview until opened or ranked. Identity export is a standalone design specification; library restore uses Export backup.

Limits: 500 collections; 10,000 entries per collection, explicit ratings, saved identities, and interpretations; 10 MB import files. Browser quota can be lower: failed writes show a notice and recommend export. There is no cloud sync or authentication. Browser storage belongs to its origin, so changing ports creates a separate local library.

Existing IndexedDB caches retain DNS/RDAP responses, sessions and matches. Deterministic candidate replay remains the continuation mechanism. Only exact-name positive NS evidence skips RDAP; NXDOMAIN does not prove availability. Domain absence is reported as possibly available. No purchase or public publication is performed.

Production build retains the content-addressed service worker and lazy dictionary cache. New fonts are bundled locally with OFL and Apache license notices; no remote font CSS or analytics is used. There is no runtime AI endpoint in either development or production. The v1 UI, old storage adapters, old review formats and their obsolete tooling have been removed.
