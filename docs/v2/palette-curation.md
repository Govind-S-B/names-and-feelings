# Palette curation

Reviewed live on Coolors Trending on 2026-11-28: https://coolors.co/palettes/trending.

`core/palette-library.json` contains 24 role-based treatments referencing a bounded selection of those palettes. Each record carries the source name and exact Coolors color URL. The source colors are reference material; our role choices, added readable inks, feeling profiles and descriptions are editorial judgments, not Coolors classifications or a psychological dataset.

The useful change is matching a whole composition. A palette carries its own temperature, saturation, lightness and contrast relationships. A word no longer assigns three independent feeling hues. Text contrast is solved separately: keep the accent fill, then select a readable ink or use the canvas ink for small accent text. This avoids turning orange into brown just to satisfy a text rule.

Palette and type matching share a weighted distance over specified feelings. Values near the midpoint carry less weight than strong or explicitly avoided qualities. Missing font tags mean neutral, rather than an invented low rating. A close score is not a probability or a claim of unique correctness.

The first isolated reading gets its best-scoring palette and font. The board prefers less-repeated alternatives only among palettes within 0.03 of the best score and at most six fonts within 0.012 of the best score. Reuse penalties are capped. This produces bounded diversity among plausible treatments; neither spelling hashes nor list position can pick an unrelated palette. Handwriting requires a playful signal and condensed faces require a bold signal to avoid a style penalty. All 60 pairs remain selectable manually.

Palette variation stays within that close-fit pool and never changes the selected font. Strong airy/calm briefs remain light; strong mystic/lyrical briefs with airy explicitly avoided remain dark in regression checks. These are design constraints, not universal laws about emotion and color.

The sound model starts from broad phoneme-class averages and now retains positional attacks from firm consonant clusters and closures in a separate, explicitly heuristic correction. Similar names can have similar readings, and semantic associations such as “clang” inside Clangar are not automatically extracted. Manual pronunciation, the evidence panel, attributed meaning notes and personal interpretations remain available. The research coefficients and displayed source projections are unchanged. The revised interpretation is versioned in the generation cache key and applies consistently to reading and generation.
