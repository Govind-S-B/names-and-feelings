# Palette curation

Reviewed live on Coolors Trending on 2026-11-28: https://coolors.co/palettes/trending.

`core/palette-library.json` contains 32 role-based treatments referencing a bounded selection of those palettes. Each record carries the source name and exact Coolors color URL. The source colors are reference material; our role choices, added readable inks, feeling profiles and descriptions are editorial judgments, not Coolors classifications or a psychological dataset.

The useful change is matching a whole composition. A palette carries its own temperature, saturation, lightness and contrast relationships. A word no longer assigns three independent feeling hues. Text contrast is solved separately: keep the accent fill, then select a readable ink or use the canvas ink for small accent text. This avoids turning orange into brown just to satisfy a text rule.

Palette and type matching share a weighted distance over specified feelings. Values near the midpoint carry less weight than strong or explicitly avoided qualities. Missing font tags mean neutral, rather than an invented low rating. A close score is not a probability or a claim of unique correctness.

The individual word now has a stable recommendation, independent of the rest of the board. Local ranking considers its sound/letter structure and the actual palette's lightness/chroma/warmth as well as the broad qualities. Only the word’s salient cues enter the color brief, so correlated calm/round defaults cannot dominate every result. Similar names may share a palette; arbitrary uniqueness is not a fit criterion. Eight additional role arrangements reuse existing sourced colors to make saturated and dark canvases available without modifying accents for contrast. All 60 font pairs remain selectable manually.
