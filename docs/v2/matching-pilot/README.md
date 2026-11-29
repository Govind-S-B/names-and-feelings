# Name-to-identity pilot

Completed 2026-11-29. This branch contains a development experiment and an offline comparison page. It changes no application matcher, collection, saved identity, font library or production UI.

Open [the comparison page](index.html). It embeds its fonts and data, works offline, and stores optional choices under its own manifest-specific browser key. The Board tab compares the proposal with the current app. A fixed catalogue order resolves proposal ties for display only; those choices are not represented as strong preferences. These four controlled color treatments are experimental stimuli, not a proposed production palette library.

## What happened

- Generated 24 fresh names across four mixes, with six names per mix and lengths 6–8. Excluded exact names from teacher training and the earlier reviewed samples; required phoneme edit distance of at least 3 from reviewed names and other selected names.
- Every selected name received a fresh RDAP “possibly available” result. The lookup examined 116 domains: 87 were rejected by DNS, 29 reached RDAP. There were no RDAP retries or throttles. This is registry evidence at the saved time, not a guarantee of registration or trademark suitability.
- A name-only Claude proposer saw spelling, assumed pronunciation and realized structure, but no visual examples or generating feelings. It chose from four type voices, pale/deep palette structure and two hue families, with ties allowed.
- A fresh Claude Sonnet reviewer saw 48 factor comparisons and four reordered repeats as rendered images. It could not see assignments, generator labels or code. A separate fresh Sonnet reviewer saw 12 swap comparisons and 24 comparisons against the current app's identity at `d3463f6`.
- Both sides of the baseline comparison use the same specimen layout and Inter body copy. The current app supplies the baseline wordmark face/weight and palette. This compares those choices, not the two application interfaces or their body-font pairings.
- Froze and hashed the name sample, catalogue/trial order, proposals and pairings. Preserved raw review outputs. One reading error and four ambiguous tie encodings were clarified explicitly, with the original data retained in `blind-review.json` and the corrections in `review-correction.json`.

## Results

| Comparison | Proposed | Current / swapped | Equal |
|---|---:|---:|---:|
| Complete treatment vs current app | 14 | 3 | 7 |
| Assignment vs swapped treatment, distinct cases | 7 | 1 | 1 |

All three identical swap controls were called equal. The four reordered factor comparisons were consistent after the explicit tie clarification. This reviewer saw repeats in the same session, so consistency is a diagnostic, not an independent reliability estimate.

| Factor | Text/image fractional agreement | Always choose most popular option | Shuffled-name expectation |
|---|---:|---:|---:|
| Type | 0.521 | 0.438 | 0.293 |
| Pale/deep structure | 0.708 | 0.563 | 0.482 |
| Hue | 0.542 | 0.563 | 0.500 |

Fractional agreement averages the probability of matching when choosing uniformly within each reported tie. It is not accuracy. The shuffled expectation preserves each reviewer's option distribution while breaking the word pairing. No significance or population claim is made from this small, related-model sample.

The name-only proposer left hue tied on 22 of 24 names. Its prompt explicitly required a credible association for a hue preference, so this does **not** demonstrate that people have no sound/color associations. It shows that this conservative proposal method did not resolve hue. Typography and palette structure have a more useful development signal here.

## Wins and failures worth keeping

- **Dumuna, Ludimola and Subaroly:** rounded type reinforced the soft, bouncy reading. The controlled treatment was preferred to the shipped version. This is model preference, not a license to prescribe rounded type for every sonorant.
- **Molunary:** the recognizable lunar echo supported a deep blue serif treatment; both independent readings found that plausible.
- **Caftena:** the name-only proposal over-weighted hard consonants and selected a dark condensed treatment. The blind factor review preferred a café-like serif, and the whole-card review preferred the current light teal sans. This is disagreement worth preserving, not a name-specific rule to add.
- **Zaproban and Trifisha:** the current treatment was preferred. Do not tune these examples away and then call the sample a holdout.
- **Vomard, Ovulan, Zumban and Subaroly:** the name reader flagged vomit, ovulation, Zumba and Subaru echoes respectively. These are provisional association notes, not verified conflicts. A pleasant visual treatment cannot establish naming suitability.

## Decision

Proceed with curated complete treatments and separate compatibility terms for typography and palette structure. Keep ordered sound/shape features and bounded lexical context. Expand the candidate voices and palette compositions before fitting: these four faces and four colors are a deliberately restricted experiment. Keep the extensive free font library intact.

Do not ship the four-color pilot as the new generator, reinstate a handwritten phoneme-to-hue formula, or add arbitrary variety to hide ties. Exact hue needs richer visual preference examples and context; it can remain an editorial choice where unresolved. The next training set should include palette-only, type-only and whole-treatment preferences, plus popularity and swap controls. Freeze new phonetic-family holdouts before labeling. The 24 names here are now development data.

This pilot supports further work; it does not validate a learned matcher. No matcher was trained. All reviewers were Claude-family models, mostly expressing low confidence; shared model priors, catalogue restrictions, English assumptions and the lack of human responses limit the conclusion.

## Verification and reproduction

The self-contained page passed font-load checks, actual text contrast checks, hue/lightness/chroma matching checks, desktop/mobile overflow checks, answer persistence and export, and axe checks with zero violations in the checked state. It issued no HTTP requests during file-based browsing. Pilot storage is separate from `bne.studio.v2`.

From the repository root with existing dependencies:

```sh
node --import tsx web/scripts/identity-pilot.mjs check
node --import tsx web/scripts/analyze-identity-pilot.mjs
node --import tsx web/scripts/render-identity-pilot.mjs --render
node --import tsx web/scripts/render-pilot-pairs.mjs --render
```

Chrome defaults to the local macOS Google Chrome path; set `CHROME_PATH` on another host. Rendering needs no model or provider network access. The collection command performs live domain checks and intentionally refuses to overwrite the frozen manifest. `PILOT_BASELINE` selects the checkout used for a new sample's baseline; do not relabel a changed baseline as `d3463f6`.

Font metrics were measured locally in the preceding experiment and copied here for cap-height normalization. The font files and licenses remain the repository's existing local library. No new font or model dependency was installed.

Source files: `manifest.json`, `catalogue.json`, `predictions.json`, `blind-review.json`, `review-correction.json`, `pair-manifest.json`, `whole-card-review.json`. Computed summaries: `results.json`, `whole-card-results.json`, `verification.json`. PNG specimens are in `images/`; repeated multi-megabyte pair HTML pages are regenerated rather than tracked.
