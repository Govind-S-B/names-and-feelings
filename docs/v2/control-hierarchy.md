# What controls the names, and what describes them

The generator controls and sound-analysis readouts are different systems. A sound score of 68 is not a 68% recipe weight or 68% influence on generation.

| Layer | Role | UI |
|---|---|---|
| Letters, vowel groups, opening, ending | Hard constraints: candidates that do not fit are excluded | Tune and Advanced search |
| 15 mood recipes and their relative weights | Blend the sound targets, characteristic letter patterns, rhythm, signatures and learned mood evidence | Tune and Advanced search |
| Sharpness, Weight, Novelty | Override three recipe values, each 0–10 | Tune and Advanced search |
| Batch size, seed, page, lookup settings | Amount, deterministic sequence, continuation and domain checks | Advanced search |
| Six sound attributes | Describe an existing pronunciation; not inputs to the generator | Details → Sound analysis → Sound profile |
| Ten feelings | Formula-based descriptive labels derived from six attributes | Top-three sound-character chips |
| LEX-ICON scales | Research projection from sound categories; five also feed the descriptive attributes | Details → Research & limits |

Tune is the quick editing surface for the same configuration exposed in Settings. It does not use a weaker or different engine. Presets store the full configuration.

## What percentages can honestly mean

Mood weights are relative. Calm 80 and Playful 40 mean 2:1, so the recipe contributions are 66.7% Calm and 33.3% Playful. They do not mean 66.7% of the results will be Calm. Those shares blend numeric character values, sound/ending bonuses, signature penalties and the learned mood term before generation and selection.

The generator has no fixed percentage attribution across all controls. Shape constraints can remove every candidate; mood choice changes several terms together; dials also change the proposal distribution. Seed changes sampling order. A claim such as “mood 60%, sound 30%, research 10%” would be false.

The implemented score combines:

- sound-target fit × 0.6, plus characteristic sound/letter bonuses, multiplied by the recipe's focus;
- whole-word structure and pronunciation penalties, with early sounds and endings weighted more;
- learned mood-reading evidence × 1.5 (with a saturation cap);
- learned quality × 2.0;
- a familiarity/prior term × 1.0, weakened by novelty.

These are coefficients on different-valued terms, **not percentage shares**. Their contribution varies by candidate. The code is in `core/generator.ts` (`MoodSpace` and `score`) and `core/constants.json`.

Sharpness (internal key `energy`) also moves internal sharp +0.8 and flow −0.6 relative to its dial offset. Weight moves internal brightness −0.6. Each supplied dial first replaces its recipe target. The generator also adds a separate scoring term using `(override − recipe) / 5`, with gain 1.0, for those dimensions and the coupled dimensions above. Novelty additionally adds half its offset to rare-letter units and changes familiarity pressure. These three coupled controls were chosen as the less-overlapping editing surface; the analysis's six attributes are not six hidden editable generator knobs.

## Why fitted settings look different from sound scores

“Discover names like X” uses `fitProfiles` in `core/inverter.ts`. It chooses the single recipe under which the exact spelling is most probable, then tries 11 × 11 × 11 whole-number dial settings. A small penalty discourages departing far from the chosen recipe. It does not fit a fifteen-way blend and does not recover the original search.

Consequently Fitted settings correctly shows one recipe at 100%, its three dials, and the spelling's structure. Original configuration shows the actual recipe mix/configuration stored with the board. Neither is the ten-feeling chart.

## The analysis values

The six attributes are computed from pronunciation, research-category coefficients and explicit structural heuristics. When all phones have category coverage, five LEX-ICON dimensions feed activity, weight, edge, flow and novelty. Brightness uses the tuned sound table. Cluster/closure adjustments are then applied. These remain estimates, not measurements of listener responses.

The ten feeling scores are weighted combinations of those attributes, independently clipped to 0–1. They do not sum to 100 and are not calibrated probabilities. For the numbers pasted in the question (an arithmetic illustration, not a fresh reading of a particular name):

`Crisp = 0.65 × edge + 0.25 × brightness + 0.10 × (1 − flow)`

Using edge 0.69, brightness 0.67 and flow 0.36 gives 0.68, displayed previously as 68. This is why several feelings can all score highly. The redundant numerical chart is removed; the descriptive chips remain.

LEX-ICON has 24 source dimensions; the UI omits two sensitive dimensions and displays 22. Its signed values are category-average regression projections, with absolute values ≤0.171 labelled Neutral. They are neither generator weights nor likelihood percentages. The projection is an unvalidated extension to whole words, and unsupported phones prevent a whole-word result.

The normal generator and reverse fitter do not consume these analysis scores. The separate console helper `bne.similar` maps analysis feelings into a new recipe mix explicitly. Analysis and letter/sound features also guide palette and typography choices; that visual matching does not change generated spelling.

## Domain cache

DNS results honor TTLs. Saved final domain results and filtered session matches are reused unless Fresh checks is requested. This reduces repeated provider requests and rate-limit pressure, not just latency. A saved availability observation is not a current guarantee.

Reverse now performs a fresh domain lookup on submission; manual Recheck remains fresh. Batch caching is retained. Clear lookup cache clears domain/DNS records **and** cached filtered sessions/matches. Reset all app data additionally clears the library, preferences, presets, old app keys and app-owned offline caches, after confirmation. No other origin data is cleared.
