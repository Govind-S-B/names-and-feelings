# App treatment preview

The actual generator and unsaved collections now use an offline example matcher (design version 5). **New look / Original look** compares the same names, pronunciation, order and domain evidence in place. The old design-version-3 function is retained and tested against all 24 frozen pilot identities. Earlier historical snapshots are used verbatim in Original look.

The heart saves the displayed snapshot, including the original look when selected. Saved identities are not restyled. The comparison is a session-only preview; it does not migrate collection data. Font and palette switching is removed from browse cards; the full 60-pair font library and independent palette editing remain in detail.

## What the matcher does

Twenty-four examples pair a pronunciation with a complete font/palette treatment. Claude curated from the existing 60 font pairs and 32 palette sources; see `app-treatment-curation.md` for the raw response and the two subsequent corrections. These are development-time editorial choices, not human-validated labels.

Retrieval compares six independent LEX-ICON input coordinates plus uncovered-phone proportion, ordered ARPABET edit distance, syllable/opening/ending/cluster structure with explicit stop attacks, letter shape, and realized generator grammar traits. The weights are explicit editorial defaults, not fitted scientific estimates. Unknown phones remain represented; the model does not count all 19 correlated LEX-ICON output scales as separate evidence. Search settings govern generation only. Seed, board order, other cards, availability and quality scores do not choose the treatment. No hash variation or palette quotas are used.

Each match supplies the whole palette and font pairing. Palette fills are kept intact; text colors are selected from the same palette where possible, and actual role contrast is checked. Hue is an artistic choice carried by the example, not a measured sound-to-color association. Semantic cues and hazard notes in example curation are not transferred to neighboring names. The coffee and lunar-dependent treatments were replaced before integration.

## Limits

This is a small example-based preview. It has gaps, particularly buzzing endings and unusual rhythms, and can give a soft face to a harder-sounding neighbor. Nearest-example selection has boundaries; close words can fall on different sides. The sample mostly covers 6–8-letter invented English-readable names. Long words and other pronunciations still render, but treatment fit is unvalidated. No semantic model runs at runtime. Similar names can and do share treatments.

The earlier pilot's 14/3/7 preference result applies to its four controlled treatments; it is **not** a score for this new wider-catalogue matcher. The user can now judge the new approach inside the real product.

## Verification

- Four actual generator batches, 24 fresh names each, with live .com filtering: 181 DNS and 103 RDAP requests; all selected results had an RDAP no-record result. See `live-verification.json`.
- Browser checks: global comparison changes appearance without changing names/order or stored collections; heart saves either displayed look; detail matches; saved looks survive reload; no browse switchers; explicit Load more; no generation on scroll; 320/390px overflow checks; zero axe violations in checked states.
- Offline checks: existing snapshots, new previews, manual detail choices and saving work after local font loading with network disabled; no API or external requests for matching.
- Unit checks: all catalogue references, intact main palette colors, contrast, deterministic fresh-name retrieval, older snapshot validity and exact original baseline reproduction. Production build and full repository tests run separately.
