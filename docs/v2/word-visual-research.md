# Matching an identity to the individual word

Reviewed 2026-11-29. Decision: use the name's own sound, visible letter structure and bounded lexical associations to rank complete palettes and font pairings. The search brief proposes names; it is not a visual brief copied onto every result.

## Evidence and limits

- **Sidhu, Vigliocco & Pexman (2022), Journal of Memory and Language.** Their phoneme associations include activity, valence, potency and novelty. This supports retaining multiple dimensions, not assigning one emotion per phoneme. It does not validate a formula for invented-name branding. [Author manuscript and abstract](https://discovery.ucl.ac.uk/id/eprint/10147434/), accessed 2026-11-29.
- **Doyle & Bottomley (2011), Psychology & Marketing.** Their experiments distinguish visible letter shape from spoken sound; the two can reinforce or conflict. This motivates using both pronunciation and spelling, and judging rendered wordmarks. The institutional abstract was accessible; the full article was not. [Cardiff repository](https://orca.cardiff.ac.uk/id/eprint/19573/), accessed 2026-11-29.
- **Grohmann, Giese & Parkman (2013), Psychology & Marketing.** Three studies examine type characteristics including naturalness, elaboration, harmony, flourish and weight in brand-personality judgments. We use this as support for structural type descriptions, not the claim that any particular font predicts a feeling. Publisher/author abstract evidence only. [Author record](https://papers.ssrn.com/sol3/papers.cfm?abstract_id=2027518), accessed through indexed abstract 2026-11-29.
- **Jun & Lee (2022), Journal of Retailing and Consumer Services.** The reported relationship between audiovisual congruence, brand response and memory motivates checking the combined name/type treatment. Full text was inaccessible, so no effect size or universal generalisation is adopted. [Publisher](https://doi.org/10.1016/j.jretconser.2021.102724), accessed through indexed abstract 2026-11-29.
- **Jonauskaite & Mohr (2025), Psychonomic Bulletin & Review.** Their systematic review finds many-to-many color/emotion associations, with lightness, saturation and hue all relevant. Abstract associations do not establish an effect on experienced emotion in a specific brand context. Thus we compare whole palettes and measurable tone/chroma; hue is not an emotion lookup table. [Open article](https://pmc.ncbi.nlm.nih.gov/articles/PMC12325498/), accessed 2026-11-29.
- **Palmer & Schloss (2010), PNAS.** Their ecological-valence account links color preferences to affective responses to associated objects. This supports considering recognizable meanings alongside sound, but does not establish the right hue for a new name. [Author PDF](https://palmerlab.berkeley.edu/pdf/Palmer%26Schloss%282010%29.pdf), accessed 2026-11-29.

## What the code audit found

Generated identities already received an individual `Impression`; the selected search feelings were not directly copied into them. The loss happened downstream: broad category averages became ten correlated adjectives, and both visual libraries were matched only to those adjectives. In the fixed, previously live-checked Calm + Playful sample, all 24 initial recommendations used a serif. Semantic notes were explanatory text only. Board reuse penalties could also change a word's treatment with list order.

## Implementation boundaries

The new visual reading retains phoneme sequence, vowel/consonant balance, closures, repeated beats, and coarse visible letter structure. These observations inform a small set of design traits. Structural font ratings, numerical weights and the mapping into palettes remain editorial hypotheses, not fitted psychological measurements. Lexical cues are bounded and attributed; an invented name with no recognized association is not assigned a fabricated meaning. Personal interpretation remains available.

Evaluate independent of the generating brief, on the same names before/after, with .com filtering enabled. Ask for blind name and image critiques without disclosing desired feelings. Diversity alone is not success: similar names may deserve similar treatments. Preserve exact saved snapshots and the independent cycle controls. Contrast remains a separate numerical constraint.


## Historical semantic-reading experiment

The earlier prototype used a narrow Claude Sonnet reading that saw each name and its ARPABET pronunciation, together with the curated catalogues. It did not see the generator's search feelings or a target aesthetic. It returned overlapping qualities, concrete cues, a caveat and three alternatives each for font pairing and complete palette. Local contrast code assigns text roles afterward; the model cannot invent colors, fonts or contrast numbers.

The instant heuristic alone still groups many soft names into similar palettes. This remains a limitation, not evidence of universal associations. That prototype model layer handled subtler ordinary-word echoes and internal tensions, but can also overinterpret them. Prompt guidance explicitly distinguishes written doubling from spoken phoneme repetition, avoids assuming a trilled R, and forbids invented etymology or cultural certainty. All readings remain provisional.

The 24-name visual evaluation uses six names from each of four earlier live .com-filtered batches. `word-design-review.json` preserves the original availability evidence/time, each complete identity and its actual model reading. `screenshots/word-design-*.png` hide quality captions for blind inspection. This is model-based design review, not a listener study or a fresh availability check.

## Visual critique and resulting change

The first blind image review preferred the rounded, bouncy Moppura, technical Tikeris and fine-serif Tharula treatments. It flagged a too-heavy Sholoma, a stern Senalor, and blunt sans faces on smooth Sularon/Savenar. A second intermediate review found Sholoma and Senalor improved, Savenar partly improved, and Sularon still too compact. These were opinions about those renders; they are not a score for the whole system.

The concrete general fix was to include **actual display weights and color-role order** in the model's catalogue, and loosen the blanket tight wordmark tracking. The final recorded batch uses that catalogue. It gives Sularon a reading serif, Savenar a humanist sans, and keeps distinctly rounded, geometric, slab, mono and calligraphic voices elsewhere. No sample-name overrides were introduced. Some palette overlap remains appropriate; there is no forced diversity or promise that every first choice is optimal. Each card exposes alternatives.


## Offline decision and calm/playful correction · 2026-11-29

The user chose local, instant computation. The model endpoint, runner, prompts, probes and refinement controls were removed. Existing review snapshots remain readable; the earlier AI render artifacts above are historical, not examples of current runtime inference.

A fixed 24-name calm/playful batch exposed a separate collapse in the local matcher: 12 Antique rose, 12 Rose paper; 13 Patrick Hand. All were previously accepted with the .com filter on. Broad correlated feeling targets dominated color matching, and nasal repetition inflated the bounce signal used for type.

The corrected matcher creates a sparse visual brief from the individual name's salient sound/shape cues. Nasal repetition is not treated like repeated stops; written zz is distinguished from ss. Handwriting requires stronger expressive evidence. This is a general rule change, with no sample-name exceptions, random hash, neighbour penalty or palette quota at runtime. A regression guard checks the representative batch does not collapse again.

`offline-design-review.json` and `screenshots/offline-design-*.png` contain current local outputs for all 96 names, preserving original registry evidence and timestamps. The calm/playful board is shown in full. This improves visual variety but does not establish a unique correct palette for each name; similar words can still share treatments, and cultural/semantic interpretation remains limited by the local rules.

The unchanged 24-name comparison now yields 9 palettes (maximum 5 repeats) instead of 2 (12 repeats each); `offline-design-comparison.json` records the full counts. A separate fresh .com-filtered batch yielded 7 palettes and 11 font pairings. Neither board uses runtime AI or a repetition cap; these counts are observations, not proof of psychological fit.
