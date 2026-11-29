# Rethinking name-to-identity matching

Status: investigation requested by the user on 2026-11-29. The experimental design-version-4 changes are isolated in `/private/tmp/name-feeling-refinement`. They have not been merged, pushed or installed into the durable v2 checkout, which remains at `d3463f6`.

Update: the [24-name pilot has now been run](matching-pilot/README.md), with frozen `.com` evidence, separate blind image reviews and current-app comparisons. It supports further work on type and palette structure, with unresolved hue and explicit failures retained. The pilot and its offline review page are isolated on `research/name-identity-pilot`; no replacement matcher has been trained or installed.

## Findings from the actual inputs

- **Search settings are intent, shared by a batch.** The current Calm + Playful collection stores calm .8, playful .35, length 7, a seed and the corresponding mood/blend. These cannot distinguish its 24 names. Realized token structure can.
- **LEX-ICON is informative but low-dimensional.** The coefficient resource has 24 scales; 19 are currently considered for visual use. Their six-column coefficient matrix has rank 6. They are transformations of broad sound-category proportions, not 19 independent perceptual observations. Source averaging loses order.
- **Exact collisions occur.** On the fixed 96-name evaluation set there are 72 exact research vectors, including an unsupported-vector group. Clabran, Candror, Praglan, Tambrol, Broncam, Cruglan, Drankam and Braplon share one vector. Sholoma, Solloma, Nuphoma and Tharula share another. Different rendered treatments cannot be justified by these vectors alone.
- **Derived adjectives are not extra evidence.** The six app axes and ten product feelings reuse those same sound/shape features. Treating all as independent matching inputs overcounts their shared signal.
- **The existing teacher is valuable but answers a different question.** `data/teacher-judgments.tsv` contains 4,450 rows for 2,610 spellings; 2,512 grammar-supported names enter the trainer. Labels are judged mood and name quality, not palette/type compatibility. The teacher provides 15 mood predictions using slot/shape features and a separate quality score.
- **An evaluation filename is not an independent split.** `teacher-heldout.tsv` has 719 rows for 641 names, 539 overlapping training spellings. Only 102 spellings are unseen by exact name. The stored .711 mood-agreement/.482 quality-correlation values instead come from the trainer's name-grouped five-fold cross-validation. These are separate evaluations. Existing documentation acknowledges reused anchor names. A new visual-matching experiment needs its own split, including phonetic-family separation.
- **Font tags also collapse information.** The 60 pairings have 50 distinct hand-assigned visual vectors. Source Sans 3, Lato, Open Sans and Cabin share one; Lora, Literata, Crimson Pro, Spectral and Alegreya share another. Glyph measurements add physical shape information but are not taste labels.
- **Visual correspondence lacks supervision.** We have measurements and name judgments, plus a small number of model critiques. We do not have a well-controlled dataset of which complete identity suits which word, or a tested mapping from sound to exact hue/type.

## Descriptor inventory supplied to Claude

| Layer | Available data | Appropriate role |
|---|---|---|
| Intent | Feeling targets, mood/blend, energy/weight/novelty dials, length, syllables, opening/ending, seed | Search constraints; not a substitute for the individual reading |
| Pronunciation | ARPABET sequence, source, uncertainty, stress where provided | Primary ordered sound representation; preserve alternative readings |
| Realized grammar | Slot tokens, tags, syllables, complexity, consonant/vowel echoes, reduplication, manner variety, place trajectory, sibilants, vowel groups, closure | Independent structure retained before averaging |
| Research projection | Raw signed LEX-ICON values, coverage, gaps, extrapolation labels | Low-dimensional, uncertainty-aware evidence |
| Generator sound descriptors | Seven per-token editorial values; positions, onset/ending and trajectories | Features to evaluate, not research-calibrated truth |
| Learned teacher | Fifteen mood logits/distribution, quality prediction, token/slot features | Candidate perceptual prior; validate outside its training families |
| Name mechanics | Trigram surprise, clarity/ambiguity, length, letterform pattern | Familiarity and typography constraints; not color semantics |
| Lexical/context | Limited attributed English notes, supplied interpretation | Semantic anchors only when known; no invented etymology |
| Visual catalogue | Curated palette roles and source URLs; font families, styles, weights, actual glyph metrics | Candidate design descriptions and hard readability constraints |
| User feedback | Hearts on exact identities, explicit name likes/passes | Personalized ranking; a whole-card heart does not isolate font versus color preference |
| Availability | Actual DNS/RDAP evidence, estimated taken probability | Eligibility only; exclude from visual meaning |

No additional matching rules are being shipped during this rethink. The durable v2 checkout was rechecked at `d3463f6`, with a clean working tree. The following is a proposed replacement and experiment, not an implemented or validated matcher.

## Consultation and source checks

Claude's detailed recommendation is preserved in [the consultation](claude-matching-consultation.md). It worked from our measured descriptor inventory, not its own source inspection. Its earlier card reviews are one model's impressions and cannot establish human perceptual fit.

Its central recommendation is useful: learn compatibility between a name and a curated complete treatment, using development-time comparisons, then ship a small local scorer. Additional hand-written sound-to-hue coefficients will not supply the missing compatibility labels.

Source inspection qualifies several claims in the consultation:

- **Batch intent is already separated in the audited path.** `identityFor` defaults to the individual `Impression.feelings`; `wordDesign` uses that word's phones and realized grammar. The current collapse is not proof that search settings are being copied onto cards. Keep the separation, and fix downstream loss and unvalidated mapping.
- **The teacher already groups repeated names.** `scripts/build-prior.ts` averages quality per spelling after centering rounds, builds mood targets from repeat judgments, and groups exact spellings for cross-validation. Do not add a second deduplication fix. A family-level evaluation and repeat-agreement audit would still be useful if its predictions enter visual matching. Its existing metrics remain descriptive of its original task and split.
- **Smooth scores do not ensure smooth selections.** A learned score still has a discrete winner and can still collapse to a popular treatment. Compare actual assignments and margins against baselines.
- **A hash is not evidence of fit.** Do not distribute names across near-ties by spelling hash, neighbor penalties, or palette quotas. Use a stable editorial ordering for unresolved ties, accept shared treatments, and record low confidence internally.
- **Equal font vectors do not prove equal fonts.** Keep the extensive free library. A few width/density measures miss terminal shape, contrast, rhythm, optical size and expressive detail. Use a smaller pilot selection without deleting families because coarse features happen to collide.
- **Stress is not always available.** Use a stressed-vowel feature only when marked in the supplied pronunciation; otherwise mark it missing. Never invent stress or silently present a spelling fallback as confirmed pronunciation.

### Narrow additional research: describing type from images

[FontCLIP, Tatsukawa et al. (2024)](https://arxiv.org/abs/2403.06453) and its [official implementation](https://github.com/yukistavailable/FontCLIP) provide semantic font retrieval from text and/or images. The paper describes fine-tuning on 200 Roman fonts annotated with 37 structural and perceptual attributes, including serif/thin and friendly/warm/happy.

This is a candidate for **development-time catalogue description**, not evidence that an invented name has a correct font or color. Render several common probe strings per font, aggregate descriptors to reduce dependence on one word, and check whether the representation separates faces our hand tags collapse. Keep actual-word width and legibility checks separately. No model, weights, training data or new fonts have been downloaded or adopted. The inspected source describes the capability; it has not been tested on our library. Font-data rights and weight dependencies would need checking before adoption. The source search cost $0.007 via treg.

## Recommended direction

**One name reading, several plausible complete treatments, one stable recommendation.** Feelings remain a useful explanation and search interface, but do not have to be the lossy intermediate representation through which every color and font decision passes.

1. **Represent the individual word before averaging.** Retain ordered sounds, actual onset and ending, vowel movement, syllables, clusters, repetition, and visible letter structure. Retain the compact sound-category projection with its coverage and missingness. Compare the teacher's mood predictions as an optional feature block; they are not extra human observations. Treat bounded known lexical associations as a separate contextual layer. No invented etymologies.
2. **Curate whole visual treatments.** A candidate contains a palette with explicit roles, actual display face and weight, body pairing, and restrained spacing. Validate its coherence independently of any name. Keep source colors intact in the first experiment; if readable roles cannot be assigned without wrecking the palette, reject the candidate instead of repairing it with arbitrary black. Check actual text/background contrast and wordmark fit separately.
3. **Learn fit from controlled comparisons.** Ask which of two treatments suits the same name, with ties allowed. Compare color while keeping type fixed, then type while keeping color fixed; also judge the complete combination. A treatment that wins for every word may simply be attractive, which is not word-specific matching.
4. **Only after the pilot, fit a small regularized compatibility scorer.** A possible score is `word × palette + word × type + curated palette/type coherence`. Train on pairwise differences so global attractiveness does not masquerade as a word interaction. Begin with a low-capacity model and baselines; choose complexity by independent evaluation. Score only approved combinations. Do not let an opaque large model or another layer of hand-picked coefficients become the default.
5. **Run locally.** Export catalogue data and compact learned coefficients. No network model call during generation, browsing or ranking; domain checks retain their explicit network exception. Cache by name, pronunciation, deliberate user interpretation and model/catalogue version. Seed, neighbors and collection order never influence identity selection. Preserve exact saved snapshots across model versions.

The joint score is a hypothesis to test, not a reason to claim the problem solved. Curated whole treatments prevent palette and type from independently chasing incompatible moods, while separate score terms let us discover whether color, typography or both carry useful word-specific information.

### What the richer inputs can and cannot support

The generator settings tell us what was requested. Its **realized** tokens tell us what was actually produced. The latter are useful for distinguishing results within calm + playful; the shared settings are not. A generator intentionally narrowing its names to a similar sound means some visual similarity is appropriate.

Sound and letter shape can motivate hypotheses about roundness, abruptness, weight, rhythm and brightness. They do not establish a unique exact hue. A few familiar lexical associations can support a direction, but arbitrary invented names do not have comprehensive offline semantics. Palette hue is therefore partly editorial choice among compatible treatments. Personal preference can refine that choice over time, but a heart on a complete card cannot tell us whether the name, palette or font caused the like.

## Small first experiment — before training

This is a feasibility pilot, not a product validation study. It deliberately avoids demanding hundreds of choices from the user before knowing whether the premise holds.

**Prepare:**

- Choose 12–24 complete treatments from the existing sourced palettes and free fonts. Include clearly different and subtly different type voices and light/deep/colorful canvases. Keep the card layout constant. Use neutral probe words to review coherence before assigning names. Record selected roles and face weights, not vague feeling tags alone.
- Generate 24 fresh names: six each from calm/playful, grounded/bold, crisp/airy and mystic/lyrical, with the `.com` filter on. Store the actual lookup evidence and timestamp. Exclude names already used in tuning and their near-neighbor sound families. Existing 96-name boards are development material only.
- Before judgments, freeze names, pronunciations, family groupings, catalogue, baseline versions and comparison order. Use a literal manifest/hash so later edits cannot quietly replace unfavorable cases. If an availability check is unknown, it is not an available example.
- Ask Claude for candidate assignments using spelling/pronunciation and concrete structure, without the generating feelings or the current matcher's recommendations. This supplies proposals, not validation. Preserve its short rationale and uncertainty separately from the blind cards.

**Review:**

- Make 12 paired-name screens from the 24 names. Each screen compares an assignment with the same two treatments swapped. Half compare broadly different sound families; half compare different words inside one generating mix. This separates coarse mood fit from the within-board problem the user reported.
- On a small subset, add palette-only and font-only comparisons against the current matcher, holding the other factor constant. Include a few reversed-order repeats to expose position bias. Allow either mapping, equal fit, and neither; there is no predetermined correct answer.
- Hide generator labels, algorithm names, rationales and model confidence. Check actual rendered cards, not lists of hex codes or font names. Use a separate blind model-review pass for the initial development experiment, consistent with the user's request for Claude taste review. Keep the assigning prompt and its rationales out of that pass; a different model family is useful where available. These remain noisy proxy judgments. Only user/human responses count as human preference evidence.

**Decide:**

- If the swapped assignments look equally appropriate, or one treatment wins across all names, the pilot has not demonstrated word-specific fit. If typography works but color does not, keep the typographic finding and stop claiming phonetics selects a particular hue.
- Consistent human preference with low position sensitivity justifies collecting training comparisons. Twelve screens do not justify a population accuracy claim or a significance claim based on treating repeated judgments as independent.
- If no human responses are available, report a model-reviewed proposal or prototype, not demonstrated human fit. Independent blind comparisons can guide further development; they do not prove user preference. Do not use the same model seeing its assignment rationale as its own validating judge. A large human questionnaire is not a prerequisite for beginning this prototype; later natural user feedback can calibrate it.
- Fit nothing during this pilot. Once reviewed, these names become development data; they are not later called an untouched test set.

## If the pilot supports learning

Use grouped train/development/test splits made **before** labeling. Group phonetic near-neighbors, not just exact spellings. Keep an untouched test with multiple generating mixes and retained `.com` evidence. Compare current matcher, intent-only matching, an identity-popularity baseline, a randomly shuffled assignment from the same coherent catalogue, and the candidate scorer.

Evaluate palette-only, type-only and combined preference; include within-family swaps as well as broad contrasts. Ablate compact sound categories, ordered/orthographic features and teacher predictions. Keep a feature block only if it helps held-out human judgments. Report ties and disagreements rather than discarding them. Estimate uncertainty at the name-family/person level; repeated positions, prompts or model calls are not independent respondents.

Before claiming demonstrated human fit, require an improvement over the current matcher on unseen-family human comparisons with an uncertainty interval excluding no improvement, and evidence beyond shuffled assignments. Fix the evaluation/sample plan before opening test labels. A model-reviewed prototype can precede that evidence and must be described as such; this is not a new permission gate or a requirement for the user to complete a questionnaire. Any implementation must preserve deterministic identity across seeds/orders, saved snapshots, numerical contrast compliance and offline operation, and satisfy a measured browser performance budget. Counts of unique palettes/fonts remain diagnostics, never a success gate.

## Work disposition

- Held: experimental design-version-4 hue targets, palette transforms and heuristic font coupling. Passing software tests does not validate their aesthetic premise.
- Preserve independently: removal of browse-card switchers, explicit Load more, snapshot saving and useful font measurements. These do not prove or depend on the proposed matcher; they can be separated from a later matching change.
- No new matching implementation, merge, push, dependency or main-preview change was made as part of this consultation.

## Claude follow-up

The follow-up agreed with the four corrections: discrete winner selection can still collapse, hash variation is not fit evidence, equal coarse font measurements do not justify merging fonts, and a small feasibility experiment should precede training.

Two additions are useful for the pilot:

- Record the margin between the leading candidates. Frequent near-ties indicate unresolved matching; do not conceal them with artificial diversity. A confidently repeated winner needs separate inspection for catalogue or scoring bias.
- Vary hue independently of lightness/chroma and typography. Keep the same palette structure and face when comparing hues, rather than comparing a pale blue serif with a saturated red grotesk and attributing the whole preference to hue.

The follow-up's proposed two-human, roughly 140-judgment-per-person study is not adopted as a prerequisite. It exceeds the intended small development pilot and the user's model-assisted taste-review workflow. Independent blind model review can guide a prototype, with its limits stated; voluntary human choices and later usage can calibrate personal preference.

Disagreement in a small pilot is inconclusive: it can reflect ambiguous pronunciation, poor candidates, task wording or measurement noise as well as individual taste. Likewise, success on a small pilot does not establish a universal sound-to-design rule. Claude's suggested numerical thresholds and example plosive-to-deep-palette rule are proposals, not validated findings or new implementation rules.
