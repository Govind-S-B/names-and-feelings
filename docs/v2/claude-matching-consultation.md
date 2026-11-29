# Claude consultation — name-to-identity matching

Received 2026-11-29 from the existing Claude Code reviewer via Paseo. This is advisory material, not validated evidence. Claude worked from the supplied descriptor audit and explicitly did not inspect source files. The adopted recommendation and corrections are in `matching-rethink.md`.

Showing 5 of 55 activities (limited to 5)

I worked from your inventory and didn't open the files, so check my claims about the data flow against `core/sound-evidence.ts`, `core/generator.ts` and the palette and font matcher before acting on them. Also remember that my card reviews are impressions from a single model, not ground truth. Treat them as noisy labels at most.

## A) Diagnosis

**1. Representation: the same evidence is counted many times.**
- The sound evidence really has about **6 independent dimensions** (the LEX-ICON coefficient columns).
- The 19 scales are combinations of those 6. Designed Impression is derived from them again. The editorial token vectors overlap with them heavily.
- Stacking these adds coefficients, not information. Every extra descriptor is another weight you have to tune, so you get whack-a-mole regressions.
- The averages throw away **order and position**. Linanno, Lommira and Linoomo collapse to one vector, while the things that actually separate names visually (onset, stressed vowel, ending, letter shapes) are discarded.

**2. Matching: argmax over a small catalog with hand-weighted distances.**
- Similar inputs all snap to the same nearest palette or font pair. That produces the family collapse.
- Small coefficient changes flip winners suddenly, which produces regressions on boards you weren't fixing.
- The chain sound → feeling words → palette feeling tags translates twice through editorial labels. "Calm" for a sound is not "calm" for a colour, and errors compound.
- If shared batch intent (search feelings and mood) feeds identity selection, it swamps the weak per-word signal and gives you one look per board, which is what I saw. It also conflicts with your stability requirement in spirit: the same word could get a different identity under a different search.

**3. Evaluation: there is no ground truth and no held-out set.**
- Each tuning pass is judged by looking at whole boards, often the same boards that drove the tuning. That's overfitting with one rater.
- Nothing measures whether the identity carries *word-specific* information at all, as opposed to merely looking nice.

**4. Scope: some failures can't be fixed with sound features.**
"Krottan" echoing "rotten," "Gorazza" echoing "gore," and "-oma" sounding medical are semantic problems. Pushing the sound pipeline harder can't fix them, and trying causes damage elsewhere.

## B) Recommended architecture

**A factorized compatibility scorer, learned offline from pairwise preferences, over a curated catalog of complete identities.**

1. **Word features (about 15–25 numbers).** Two options I considered and set aside: the 19 scales (they reduce to the 6 columns already included), and a full learned embedding (too data-hungry for the label volume you can get).
   - The 6 coefficient columns.
   - Positional features from the ARPABET: onset manner, manner of the stressed vowel and its front/back position, open or closed ending, stop vs. sonorant share in the first half vs. the second half, syllable count.
   - Orthographic shape features: share of round letters (o, m, u, n), share of angular letters (k, x, z, v), ascenders and descenders, doubled letters, length.
   - The teacher's mood vector, optionally compressed.
2. **Identity features, measured rather than labelled.**
   - Palette: OKLCH statistics for each role, lightness structure (pale, mid or deep canvas), chroma, how spread the hues are, warm vs. cool.
   - Font: your Chrome measurements (width, ink density, x-height ratio) plus coarse class (serif, slab, mono, rounded, condensed).
3. **The score is split into three parts:**

   `s(w, p, t) = wᵀ·A·v_palette + wᵀ·B·v_type + C(p, t)`

   - **A** and **B** are low-rank bilinear matrices (word × palette, word × type), each with only a few hundred numbers.
   - **C(p, t)** is coherence between a palette and a font pair. You curate it once and it doesn't depend on the word.
   - Benefits: palette and type can be learned and evaluated separately, it avoids a 48 × 60 explosion, the model is smooth (no cliff-edge flips), the weights are readable, and it ships as a few small matrices that score every cand
[Message received] e6660592-7ea2-48b1-90ed-fe7cfba992e3
Additional measured evidence for your rethink: data/teacher-judgments.tsv has 4,450 rows and teacher-heldout.tsv 719 rows (not necessarily unique names; audit before treating as independent labels). On the fixed 96 .com-filtered names, only 72 exact research vectors; collision group Clabran/Candror/Praglan/Tambrol/Broncam/Cruglan/Drankam/Braplon all share one vector. Sholoma/Solloma/Nuphoma/Tharula share one. 60 font pairings have only 50 distinct hand-assigned structural vectors: Source Sans 3/Lato/Open Sans/Cabin identical; Lora/Literata/Crimson Pro/Spectral/Alegreya identical; several other duplicates. This supports a representation/labels problem. Please address the existing learned teacher layer and source bias/held-out evaluation, not only LEX-ICON.
[Message received] e6660592-7ea2-48b1-90ed-fe7cfba992e3
Please incorporate queued audit evidence into the current rethink. New important split finding: training TSV = 4,450 rows / 2,610 unique spellings (2,512 grammar-supported used by trainer); heldout TSV = 719 rows / 641 unique spellings, but 539 overlap training (only 102 truly unseen exact names). Do not call that file an independent holdout. Stored teacher reported 0.711 mood agreement / 0.482 quality correlation is from the trainer's name-grouped five-fold CV, NOT that TSV; don't conflate these. Our new matching experiment must split before labeling, by name/phonetic near-neighbor family. The latest actual collection settings are mood calm, blend playful .3043, target calm .8/playful .35, length7, seed; settings really are shared across all24. Generator realized per-word features are the distinguishing inputs.
idate in microseconds.
4. **Selection.** Compute the score for every curated identity. Find the set whose scores fall within ε of the best. Pick from that set using a **hash of word + pronunciation**.
   - The result is deterministic and stable across list order and seed.
   - Where the model genuinely can't separate options, names spread across them naturally, without random variation and without forcing uniqueness.
5. **Batch intent does not take part in identity selection.** It shapes which names get generated. At most, use it as a final tie-break inside the ε set.

**Credible alternative: exemplar retrieval.** Curate around 150–200 anchor names with designer-chosen identities. At runtime, inherit the identity of the nearest anchor in sound space.
- **Pros:** simple, transparent, taste is explicit.
- **Cons:** it's discontinuous at the boundaries between anchors, it scales with curation labour, and its quality is capped by the anchors.
- **Best use:** generate training pairs for the scorer from it, rather than shipping it as the runtime.

## C) Descriptors

**Retain as features:**
- The 6 coefficient columns.
- The positional ARPABET features.
- The orthographic shape features. These drive typography more than palette.
- Syllables and length.
- Pronunciation uncertainty. When pronunciation is ambiguous, shrink toward neutral identities, or score both pronunciations and average.

**Condition on, as hard constraints rather than score terms:**
- Contrast and accessibility.
- Legibility of the wordmark in the chosen face, for example high-contrast serifs on names full of thin verticals, or monospace on long names.
- Curated palette integrity: don't let transforms invent colours outside the palette's hue family, such as pure black.

**Use cautiously as a learned feature:**
- The teacher's mood vector. It's a model reading of spelling, so it must never also serve as the evaluator.
- The editorial token vectors, as a prior. Let the fit decide their weight.

**Exclude from scoring:**
- The 19 scales and Designed Impression. Keep them for the explanation UI only.
- Search config and batch intent.
- Taken probability, domain availability, the quality score.
- The excluded social scales (gender, attractiveness, moral worth, safety).
- Palette and font *feeling tags* as matching targets. They're fine as a warm start.

**Labels you lack, in priority order:**
1. **Human pairwise fit judgments**: for this name, which of identity A or B fits better? This is the core missing data.
2. **Coherence ratings for palette and type that don't depend on the name.** These separate "nice card" from "fits this word."
3. **A human-to-human agreement baseline.** It sets the achievable ceiling and tells you when to stop tuning.
4. **Semantic hazard labels** for invented words (real-word substrings, medical or pharma affixes). This belongs in a separate filter, not the visual model.

## D) Curation and build-time review

**Stage 1: coherence, without names.**
- Render every palette × font-pair combination with a neutral test word plus 3–4 probe words.
- Have offline image models and a human spot-check prune incoherent combinations.
- Output: a catalog of about 150–300 complete identities, plus C(p, t).

**Stage 2: fit labels.**
- For each training name, render candidate pairs that differ in only one factor: same type with different palettes, or same palette with different type.
- Have image-capable models judge each pair blind, with no search labels and no feelings from the generator.
- Ask every question twice with the cards in swapped positions, across ≥2 prompt wordings and ideally ≥2 model families. Keep only the judgments that stay consistent.

**Stage 3: human calibration.**
- Collect about 300 pairwise human judgments from the user, plus one more person if possible.
- Measure how often the model judges agree with the humans. If model–human agreement is clearly below human–human agreement, down-weight or drop the model labels.

**Guards against judging your own work:**
- The judge never sees generator-derived feelings or teacher outputs.
- The teacher (which reads text) and the judge (which reads rendered images) use different inputs and different prompts.
- Hold names out **by sound cluster**, not at random, so near-identical vectors can't leak between training and test.
- **Only human judgments on held-out clusters can pass or fail the system.** Model labels are training signal, never proof.

## E) Experiment

**Data:**
- Training: the roughly 100 names already on the boards.
- Held out: about 40 new names from fresh seeds and feelings, with no sound cluster shared with the training names.

**Conditions:**
- (a) Current system.
- (b) Batch-intent-only baseline.
- (c) Random choice from the curated catalog.
- (d) Learned scorer, trained on training names only.

**Tests:**
1. **Swap test (the key one).** Show two held-out names with their assigned identities, next to the version with identities swapped. Ask which pairing is right. This directly measures whether the identities carry word-specific information.
2. **Pairwise preference.** Same name, two conditions side by side, with "no difference" allowed.

**Pass gates:**
- **Swap test:** the learned scorer beats the right-pairing rate of the current system, and of chance, by a clear margin. My suggestion is around 65% correct, significant on a binomial test.
- **Preference:** the learned scorer wins about 60% or more of non-tied comparisons against the current system on held-out names.
- **No regression on training names:** at least 50% wins.
- **Stability:** 100% identical identity across 3 seeds and orders.
- **Collapse check (a diagnostic, not a target):** identities should differ more *between* sound clusters than *within* them.
- **Judge validity:** model labels agree with humans about 70% or more on the calibration pairs. Otherwise retrain on human labels alone.

**Kill criterion:** if every condition sits near chance on the swap test, word-specific sound → visual fit isn't reliably perceptible with this catalog. In that case, stop investing in per-word palette matching. Let palette follow intent or curation, and keep only shape-driven typography.

**Remove rather than extend:**
- The 19-scale projection and Designed Impression as scoring steps.
- The handwritten physical → colour → emotion target chain and its bounded transforms. Keep only the contrast-compliance adjustments.
- Matching feeling tags against feeling tags.
- Batch intent in identity selection.
- All per-case rules, such as "plosive means condensed."

## F) What sound can and can't honestly tell you

**Reasonably inferable from sound, as weak population tendencies with small effects:**
- Rounded vs. angular (sonorants and rounded back vowels vs. stops and front vowels).
- Size and weight (back and low vowels read as bigger).
- Abrupt vs. continuous.
- Lightness and brightness, weakly (front vowels read lighter).
- Arousal, modestly.

These map defensibly onto **type roundness, weight and width**, and onto **palette lightness and chroma**, with only a weak link to warmth. **Sound → specific hue is mostly unsupported.** Hue should come from curation or semantics, not phonetics.

**Inferable from spelling:** letter-shape affinity (angular vs. round letters), density, length, and repeated letters. These are typographic fit and wordmark legibility.

**Needs semantic or cultural knowledge, outside the sound model:**
- Real-word echoes (rotten, gore, shalom, mop).
- Medical or pharma affixes.
- Language-family flavour ("-azza" reading as Italian).
- Category conventions (fintech blue).
- Hue symbolism (green as nature).

Handle these with the hazard filter, word notes and user overrides.

**Artistic choice, not inference:** which of several equally acceptable identities to use, and palette coherence itself. That belongs in curation (Stage 1 and the ε set). The UI should present each identity as one considered interpretation, not as a measured result.
This addendum folds the new audit evidence into my earlier recommendation. It mainly reshapes the evaluation plan and sharpens what to remove. I haven't opened the TSVs, so every count below is the one you reported.

## 1. The collisions are a resolution problem on both sides

**Word side.** These names share one research vector:
- Clabran, Candror, Praglan, Tambrol, Broncam, Cruglan, Drankam and Braplon.
- Sholoma, Solloma, Nuphoma and Tharula.

A perfect mapping still couldn't tell them apart. What happens in practice: incidental factors (ordering, tiny coefficients) break the ties, which shows up as collapse in one pass and sudden flips in the next.

There are two honest responses:
- **Add the order-aware features** I proposed: onset, stressed vowel, coda, positional manner of articulation, letter shapes. Then treat any remaining collisions as genuine sound-alikes that *should* share an identity.
- **Accept that within-group identity is arbitrary**, and pick from the ε set by hash.

Don't try to manufacture differences with more coefficients.

**Font side.** Only 50 distinct vectors cover 60 pairings (for example, Source Sans 3, Lato, Open Sans and Cabin share one, as do Lora, Literata, Crimson Pro, Spectral and Alegreya).
- Replace the hand-assigned structural vectors with **measured** features. You already have width, ink density and x-height ratio. Add stroke contrast (thin versus thick strokes on the rendered glyphs), serif presence, and a roundness/curvature measure.
- Where the measurements still tie, **merge the families into one equivalence class**. Choose within the class by hash or by editorial preference.
- Fewer, genuinely distinct type options will make the fit easier to learn, and easier for people to perceive.

## 2. Batch settings carry no information within a board

All 24 cards share calm with a playful blend (target calm 0.8, playful 0.35, length 7), so the settings can't separate one card from another. Only the realized per-word features can.

There's a deeper consequence. **The generator already narrowed those features**: it chose words that fit calm/playful, so the words on one board vary over a narrow range. Some of the sameness within a board is therefore *correct*.

What this means for evaluation:
- Judge fit **across** boards and sound clusters.
- Within one board, don't count variety as success or sameness as failure.
- Within-board variety should come only from the hash choice inside the ε set.

## 3. The teacher layer

**What it is.** The teacher predicts mood words and quality from spelling. That puts it in the editorial-label layer I recommended removing from scoring. It's also a single source: one model family and prompt style, I assume. So it carries that source's surface priors (for example, "-ora" reads as lyrical), and it's English-centric.

**Audit before reusing it:**
- **Row duplication.** 4,450 rows cover 2,610 unique spellings. Treat repeated names as replicate judgments, not as extra evidence.
  - Collapse to one label per name, with mean, variance and count, and weight by reliability, not row count.
  - The replicates are also free data: measure how well the teacher agrees with itself on repeated names. That's its noise ceiling.
- **The "held-out" file.** Of its 641 unique names, 539 overlap the training data. Only the 102 exact-unseen names are usable, and fewer will survive once you remove phonetic near-neighbours of training names. Don't call this file a holdout.
- **The reported metrics.** The 0.711 mood agreement and 0.482 quality correlation come from five-fold CV grouped by exact name. Near-duplicates (Sholoma/Solloma, the Clabran group) can fall on both sides of a fold, so these numbers are likely optimistic.
  - **Re-run with folds grouped by phonetic family.**
  - **Report against baselines:** the most frequent mood, a trigram-only model, a length/syllable-only model, and the 6 LEX columns alone.
  - Spell out how "agreement" is computed for 15 overlapping moods. Without a base rate, 0.711 can't be interpreted.

**Its role in the new architecture.** The teacher's output becomes **one optional block of word features** for the compatibility scorer. It is never a fit label and never an evaluator.
- Keep it only if an ablation shows it improves **human** swap-test and preference results on held-out families, beyond what the 6 columns plus positional and orthographic features already achieve.
- If it only matches the trigram baseline, drop it from identity selection. It can still drive generation.

## 4. Source bias and self-validation, made concrete

**The risk:** a teacher from model family X shapes the generated words, and an image judge from family X labels the fit. The scorer would then learn X's priors twice, and its scores would improve without any real gain.

**Rules:**
1. The teacher and the image judge come from **different model families**, or at minimum use different input types (text vs. rendered image) and different prompts. The judge never sees teacher outputs or search settings.
2. Run every judge question with the cards in both positions and under two prompt wordings. Keep only judgments that stay consistent.
3. **Check the judge against humans.** Measure model–human agreement on a small human set. If it's clearly below human–human agreement, use human labels only.
4. **Diagnose shared bias:** train one scorer on model labels and one on human labels, and compare them on human test labels. If the model-label scorer wins on model labels but loses on human labels, you're seeing shared bias, not fit.

## 5. Split protocol: split first, then label

1. **Define families first.** Cluster names by phonetic near-neighbours: an identical feature vector, or ARPABET edit distance ≤ 1–2, or a shared skeleton of onset, stressed vowel and coda. Every collision group is automatically one family.
2. **Assign whole families** to train, dev and test (roughly 70/15/15). Freeze the split and store a hash of it.
3. **The fixed 96 names are contaminated.** They've been reviewed and tuned against repeatedly, by me among others, so they can be train or dev only. Build the **test** set from freshly generated names across **at least 4 different settings** (not just calm/playful), because one setting covers too narrow a range.
4. **Test families stay unseen** by anyone tuning, including model reviewers, until the final gate.
5. **Catalog generalization (optional):** hold out a few complete identities to check that the scorer works on new palettes or fonts.

## 6. Additions to the experiment

- **Gate 0, representation resolution, checked before any matching work:**
  - Under the new word features, collisions should remain only within families that humans agree are sound-alikes.
  - After merging font classes, every remaining type option should be measurably distinct.
- **Gate 1, the teacher audit:** re-run CV grouped by phonetic family and compare against the baselines. Measure self-agreement on the replicate rows. Then decide: keep the teacher as a feature block, or drop it from identity selection.
- **Ablations on the human test set:** 6 LEX columns only; plus positional and orthographic features; plus the teacher block. Keep only the blocks that improve swap-test and preference results.
- **Remove:**
  - The hand-assigned font structural vectors, replaced by measurements and equivalence classes.
  - The teacher's reported metrics as evidence of quality, until the family-grouped CV is re-run.
  - The "held-out" TSV as a holdout.
  - Within-board variety as a success measure.
