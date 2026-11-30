# Architecture

The name remains primary. `MoodMix` describes the generator presets; `FeelingMix` describes sound impressions, palette roles, and type recommendations. Meaning and context remain a separate evidence layer instead of being silently collapsed into sound scores.

## Bidirectional flow

`core/profile.ts` defines fifteen tuned moods. The generator resolves all selected moods through one normalized weighted path for profile dials, character traits, signature penalties and learned scores. `mood` is a shorthand for a one-member mix, not a separate algorithm. Removed blend and feeling-target settings are rejected.

`core/feelings.ts` defines ten sound-impression labels, six sound axes and evidence cues. Reverse fitting estimates a generator recipe from spelling; sound-profile search maps the analysis weights into a mood mix. Neither recovers the unique seed or configuration that originally produced a word.

`core/reading.ts` chooses supplied ARPABET, a supplied syllable reading, dictionary pronunciation, then labelled English spelling fallback. `core/sound-evidence.ts` reports the separate LEX-ICON projection, coverage and unsupported sounds. `core/word-notes.ts` holds twenty attributed, provisional semantic reviews. The versioned reading also retains firm cluster/onset/closure cues in the designed axes; the independent research projection remains unchanged.

## Complete identity snapshots

`core/identity.ts` combines name, pronunciation, feeling strengths, actual palette tokens, selected font pairing, variation and timestamp. Its id includes name, sounds, font and colors. Hearting saves the selected name, colors and font. Stored identities must have the current complete shape and a valid identity id. Reading a snapshot validates and clones it; missing fields and old review metadata are rejected. Different combinations of the same name can be saved independently. Fonts are referenced by a validated, curated pairing id.

The 60-pair library lives in `core/font-library.json`, with structural tags, provisional qualities, descriptions and paired body faces. `scripts/fetch-font-library.py` records official Google Fonts sources, downloads the Latin WOFF2 subsets and their licenses, and emits local CSS. There are 62 distinct families and 69 used family/weight instances.

`core/word-design.ts` retains sound sequence, clusters/closures, repetition, vowel shape, visible letter structure and bounded lexical associations instead of compressing every word to its ten broad qualities. Six type traits rank editorial structural ratings on the free font catalogue; actual OKLab lightness/chroma and a warmth heuristic contribute to whole-palette matching. Coefficients are editorial hypotheses; the independent LEX-ICON projection is unchanged.

Board-neighbour reuse penalties are removed. The same word and pronunciation start with the same recommendation for a fixed search brief, regardless of neighbours or ordering. Similar words can legitimately share a treatment. Existing stored identities are never regenerated just because the design version changes.

The per-word color brief includes only salient structural cues. Broad round/calm defaults no longer enter every match; doubled stop letters and repeated stops contribute more bounce than sustained nasal sounds. Handwritten fonts need a stronger expressive cue. Typography and palette matching still use the complete curated libraries and actual role contrast checks.

All identity design is local. There is no saved AI-review format, review override, capability probe, model prompt, process runner or inference endpoint.

`core/palette-library.json` contains 32 complete treatments with Coolors source URLs, role colors, profiles and descriptions. `core/palette.ts` assigns readable text without darkening the decorative accent fill. Roles remain canvas, ink, accent, accentText, onAccent, support, onSupport. Contrast checks use actual hex values; all stored color choices must still pass. Palette variation holds the font constant.

The board shows one wordmark, a full-width two-color band and a heart. Palette choices, font previews and color values are visible beside the name. Details links to a full-width lower section separating configuration from read-only sound analysis. Contrast checks remain enforced in code and included in design exports, without a user-facing report. The stylesheet replaces accumulated overrides; fixed card proportions remove the JavaScript masonry measurement loop.

## Saved names and discovery order

Saved contains hearted names and their selected designs. Saving or removing a name does not train a preference model or reorder a board. Boards retain the generator's discovery order. History opens those collected boards on Explore.

## Browser and data

The active app is `studio-shell.ts`, `studio.ts`, `studio.css` and `studio-state.ts`. Vanilla TypeScript reuses the existing lookup worker and generator. A responsive CSS grid lays out equal-proportion cards. Default batches are 24; Settings controls batch size and optional loading on scroll. Collections initially display up to 60 already-collected cards, followed by Load more. With auto-load off, search batches require Load more or an explicit resume/continue action.

IndexedDB database `names-and-feelings-studio` stores the current library: collected boards, saved name designs, presets and preferences. App startup awaits the durable record. A valid current-version record at localStorage key `names-and-feelings.studio.v4` transfers to IndexedDB without changing its format; the source is removed only after the transaction commits. Older backup formats are rejected, with no conversion. JSON backup import validates before committing and merges current libraries; malformed input or a failed transaction preserves the existing library. Export design is a standalone design specification; library restore uses Export backup.

Limits: 500 collections; 10,000 entries per collection and saved identities. Current backups larger than 10 MB are supported. Browser quota can be lower: failed writes show a notice and recommend export. There is no cloud sync or authentication. Browser storage belongs to its origin, so changing ports creates a separate local library.

Settings → Data can reset all app-owned storage after confirmation. It blocks stale-tab writes and reports blocked deletion for retry, preserving unrelated origin data.

Existing IndexedDB caches retain DNS/RDAP responses, sessions and matches. Deterministic candidate replay remains the continuation mechanism. Only exact-name positive NS evidence skips RDAP; NXDOMAIN does not prove availability. Domain absence is reported as possibly available. No purchase or public publication is performed.

Production build retains the content-addressed service worker and lazy dictionary cache. New fonts are bundled locally with OFL and Apache license notices; no remote font CSS or analytics is used. There is no runtime AI endpoint in either development or production. The v1 UI, old storage adapters, old review formats and their obsolete tooling have been removed.
