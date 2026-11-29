# Research basis and boundaries

Reviewed 2026-11-28. The goal is a shared description space for names, colors and type, with evidence and interpretation kept visible.

## The earlier reference: LEX-ICON

[Jeong, Lee, Lee, Han and Yu, *Do Language Models Associate Sound with Meaning?*](https://arxiv.org/html/2511.10045v6), AAAI 2026, introduces natural mimetic words and constructed pseudo-words across semantic dimensions. [Repository](https://github.com/jjhsnail0822/sound-symbolism), pinned revision **4b0f7f9d5e93dd53d08c96b71f89f0506794b3b5**.

We revisited the source, not just the paper abstract:

- [`src/dataset/constructed_word/annotate_score.py`](https://github.com/jjhsnail0822/sound-symbolism/blob/4b0f7f9d5e93dd53d08c96b71f89f0506794b3b5/src/dataset/constructed_word/annotate_score.py)
- [`data/processed/art/resources/feature_to_score.json`](https://github.com/jjhsnail0822/sound-symbolism/blob/4b0f7f9d5e93dd53d08c96b71f89f0506794b3b5/data/processed/art/resources/feature_to_score.json)
- [`data/processed/art/resources/ipa_to_feature.json`](https://github.com/jjhsnail0822/sound-symbolism/blob/4b0f7f9d5e93dd53d08c96b71f89f0506794b3b5/data/processed/art/resources/ipa_to_feature.json)

The constructed-word method averages phoneme-category coefficients from Sidhu et al. Back vowels use the negative front-vowel coefficient. Values within ±0.171 remain neutral. The numeric resource contains 24 dimensions; the paper discusses up to 25. `core/lexicon-coefficients.json` preserves the numerical resource and `core/sound-evidence.ts` independently implements that calculation in TypeScript.

The original phone inventory is distinguished from explicitly listed broad-class extrapolations. If any phone is outside the implemented categories, no whole-word research projection is produced. We do not average the supported subset and present it as the whole word. Gender and beauty dimensions are omitted from the user-facing table. The preserved coefficients are research data; no upstream root license was present in the inspected tree. This private prototype makes no new license or redistribution claim for that resource.

Natural-word annotations in LEX-ICON use meanings/definitions and model judgments. They are not the same operation as projecting constructed phonemes. We have neither imported that entire dataset nor reproduced its experiments. Our use does not validate emotion extraction for arbitrary brand names, cultures, or pronunciations.

## Sound, meaning, and personal context

[Sidhu et al. (2022)](https://discovery.ucl.ac.uk/id/eprint/10147434/) and [associated materials](https://osf.io/gruqs/) motivate multiple sound-associated dimensions. They do not establish our product adjectives as universal psychological scales.

The app therefore keeps four layers:

1. **Intended feeling:** what the search asks for.
2. **Sound impression:** pronunciation-dependent cues and the separate numerical research projection.
3. **Meaning and associations:** attributed notes, including tensions. Kivex can sound sharp while “vex” suggests irritation; Solace carries comfort and loss; Poison can combine soft sound, danger and glamour.
4. **Personal interpretation:** the user's changes and notes, which can steer a new search or identity.

The ten product qualities and their six-axis mapping are provisional design rules. When the research projection covers the full word, selected dimensions inform five axes through explicit rescaling; unsupported words use the broader heuristic. A positional correction retains firm consonant clusters and closures that category averaging otherwise dilutes. It changes activity, weight, edge and flow together, while the source projection stays untouched. These transforms and the final adjective mapping remain our design choices. They are simultaneous strengths, not mutually exclusive labels or probabilities. A missing target quality is unconstrained; an explicit zero asks for low strength. Reusing a full reading as a target preserves the meaning of its numbers. There is no claim of a unique mathematical inverse.

The reader uses supplied pronunciation, a US English dictionary, or a clearly marked spelling fallback. Generated words retain the generator's intended sounds. Accent and language can change the reading; the user can edit pronunciation. Non-English emotion prediction has not been validated.

## Other reference projects

The earlier `docs/research-direction.md` also discussed **Wuggy**, **UniPseudo**, and **Lexifer**. They inform constrained word proposal, phonotactics, or pseudoword generation; none alone supplies a reliable universal name-to-feeling inverse. Existing generation and availability machinery is retained while the representation and interface are reworked.

[Warriner et al. word norms](https://pubmed.ncbi.nlm.nih.gov/23404613/) are a candidate for a later real-word valence/arousal/dominance layer. They are not bundled, and real-word affect norms would still not resolve every invented name's associations.

## Color and typography

[Jonauskaite et al. (2020), color–emotion associations](https://www.mpapadatoupastou.com/publication/jonauskaite-2020/) supports treating associations as both shared and context-sensitive. It does not establish a measured universal mapping from feelings to palettes. Our role assignments and variants are design hypotheses.

The current design uses 24 complete palette treatments based on a bounded live review of [Coolors Trending](https://coolors.co/palettes/trending). Individual records include exact source URLs. We assign roles and provisional feeling profiles to the whole palette; neutral colors, saturation and overall depth matter together. This replaces the earlier one-hue-per-feeling OKLCH recipe. Small text uses a separately checked ink, preserving bright decorative fills. See [palette curation](palette-curation.md) for selection rules and limitations.

[WCAG text contrast](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html) supplies the 4.5:1 normal-text threshold. [Non-text contrast](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html) supplies the 3:1 boundary threshold where the button border identifies the control. We test the role pairings shown, not every possible pair or every future application. Numerical contrast is not aesthetic approval.

Sixty curated pairings across 62 free font families provide geometric and humanist sans, rounded faces, reading and expressive serifs, slabs, monospace, condensed, display and handwritten options. The library can be searched by family or tags. Matching uses weighted distance between requested strengths and curated type qualities; the profiles are not learned psychology. Name ligatures are disabled; long and wide wordmarks scale to the card. Font sources and bundled OFL and Apache license notices are recorded separately. Static font instances are used; variable-font axes are not exposed.

## Next evidence that would change the model

A listener study should compare pronunciation-confirmed names across different audiences, record overlapping qualities and unwanted associations, and hold out names when testing the model. Preference learning should be assessed on later choices, not on its ability to repeat existing likes. Color/type reviews should include unlabelled cards and separate name, palette, and font comparisons. These studies have not been run; the current Claude reviews are development critiques only.
