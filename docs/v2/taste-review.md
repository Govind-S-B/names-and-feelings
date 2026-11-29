# Blind taste reviews

Earlier sections record earlier prototypes. The final refinement section supersedes the hue generator and varied-height card guidance.

Claude Code via Paseo, 2026-11-28, `claude-opus-5-5`. Questions were narrow artifact reviews without broad project rationale. These are a model's critiques, not human listener data or empirical psychology.

## Words

Reviewed Clerfi, Lumora, Kivex, Velora, Bronta, Numi, Tarka, Sovel, Mireli, Zekto, Solace and Poison. The useful result was the separation of sound, spelling, pronunciation, ordinary meanings and audience context.

Concrete tensions included Clerfi/clerical, Kivex/vex, Sovel/shovel, Solace/comfort-after-loss, and Poison/danger-plus-glamour. Tarka illustrates audience differences rather than one correct association. Unverified brand/trademark guesses were excluded from the app.

Four review tests guide future notes:

- **Swap:** could the same adjectives describe any name?
- **Source:** which sound, letter, meaning or association supports the claim?
- **Tension:** what pulls in another direction?
- **Fork:** which pronunciation or audience changes the reading?

## Palettes

The review compared calm/playful, crisp/airy, grounded/bold and mystic/lyrical role palettes. It caught a real design issue: requiring the large accent fill to pass small-text contrast against the canvas made orange muddy and airy colors heavy.

Applied: separate accent fill from accent text/border; use suitable ink on the fill; warm ink for earthy palettes; more depth and a contrasting support in mystic variants. All actual role contrast values are computed in code. Claude's suggested hex values were not accepted as verified contrast measurements.

## Fonts

Reviewed specific names in Nunito Sans/Inter, Fraunces/Manrope, Space Grotesk/Inter, DM Serif Display/Inter, Funnel Display/Inter and Manrope/Inter.

- Bronta/Fraunces was judged warm, crafted and sturdy; extravagant variable-font settings could make it too cute. The app uses a static font instance.
- Kivex/Space Grotesk was judged technical and sharp, with potential crypto associations.
- Mireli/DM Serif Display was judged romantic/editorial, with small-size hairline and crowded-stroke risks. Display type stays large with looser tracking.
- Clerfi/Nunito Sans was approachable but potentially generic; ligatures could alter the perceived ending. Names have ligatures disabled.
- Numi/Funnel was judged friendly but the reviewer explicitly expressed uncertainty about the exact typeface. Actual browser rendering was inspected.
- Sovel/Manrope was judged restrained but bland. The restrained option remains available, alongside more expressive pairings; there is no universally best font for the word.

Applied board guidance: emphasize names, keep font names in captions, use actual loaded web fonts, and omit intended-feeling labels on the card face to reduce priming. Card heights vary modestly for the requested Pinterest-like browsing. The font dropdown and palette button let one hold the name constant while trying alternatives.

Not claimed: calibrated emotional typography, representative audience agreement, or a measured probability of taste fit. Future reviews should involve people and held-out identities.

## Review of registry-filtered names

A further Opus review used Lephoma, Chumana, Vocaran, Gatovon, Tisakea, Livisat, Myleros and Lazanor from an actual .com-filtered batch. It identified potential medical, linguistic, and pronunciation associations. Eight attributed notes were added; uncertain existing-brand and cultural-identity guesses were excluded. The review is not used as the user's preference data. Names are not silently rejected for a possible association: the reading explains the tension.

It also found that independently mapping the third feeling to a support hue could produce unrelated pastels and muddy brown on dark canvases. Support now uses an accent-relative tint; a third quality makes a limited temperature adjustment. Dark support is lighter and desaturated. Existing saved identities retain their exact prior palette.

## Expanded library: image-grounded Sonnet review

The user requested an extensive free library and a cheaper visual curation pass. No configured review profile existed, so the pass used **Claude Sonnet 5.5, low thinking**, through Paseo. It inspected five rendered specimen sheets containing all 60 pairings; 69 family/weight instances were confirmed loaded before capture.

Applied: retag DM Sans, Figtree, Karla, Work Sans and Bricolage as grotesques; label Dosis as soft condensed/compact; reduce unsupported airy/bold/mystic associations for specific faces; visibly tag Bebas Neue as all caps; add small-size cautions for delicate-looking faces. Expressive serifs get looser wordmark tracking.

Not adopted wholesale: the recommendation to remove similar fonts. The user explicitly wanted broad choice, and differences become useful on different names. Similar options remain grouped and searchable. “Round” is a provisional felt quality, distinct from the structural “rounded terminals” classification. Reviewer speculation that some weights were clamped was not established: official CSS requests, declared weights, and browser loading were verified, but binary weight-table inspection was not completed because the local Python WOFF2 decoder lacks Brotli. No unsupported weight-mismatch claim is made.

Files: `screenshots/fonts-01.png` through `fonts-05.png`, `font-verification.json`, and `font-library-sources.json`. All type is local; the larger library adds 61 WOFF2 assets totaling 1,022,980 bytes, beyond the original font assets.


## Palette and UI refinement — Coolors reference pass

The first replacement used complete palettes but still repeated rose-and-serif treatments across most quiet and clustered names. Opus's review of live .com-filtered samples identified Clangar/Krundan as especially poor fits; Sonnet's subsequent blind image review independently called out Clangar, Duvrons and Darvalt. Both found that similar serif voices still dominated. Positive examples included Lonimba with sage, Mazzent with navy/mint/red, and Kitesha with sky/yellow.

Applied: bounded alternatives among close palette/type matches, preservation of strong consonant clusters and closures in the shared sound reading, less automatic handwriting without a playful signal, and larger domain metadata. Clangar and Krundan now retain firmer sound cues instead of inheriting mostly calm/lyrical averages. This changes the heuristic interpretation, not LEX-ICON's source coefficients or reported projections. Tests cover the cluster effect and unchanged projections for reordered identical phoneme inventories. `review-identities.mjs` renders the same names after changes; `design-review.json` preserves their original live availability timestamps.

The reviewers disagreed about whether the swatch strip was too dominant or too small. We retained a restrained strip and one primary wordmark. Their estimated contrast ratios were not used: the questioned rose-on-paper and slate-on-peach pairs calculate to 5.76:1 and 5.97:1 respectively. Automated checks cover actual hex values.

Remaining limits: broad English phoneme classes do not understand hidden real-word meanings, cultural readings or every rhythmic quality. A repeated serif can be a reasonable fit for similar liquid names. The current approach offers plausible treatments, not one objectively correct identity per name. The UI preserves manual pronunciation, personal interpretation, font choice and palette alternatives.

The same-name follow-up judged Darvalt and Duvrons closer to their sounds and Clangar partly closer, while still finding the latter too friendly and some repeated earthy treatments. Condensed wordmarks were enlarged and their tracking relaxed for legibility. We retain the remaining criticism: a bounded curated library cannot make every word visually unique or infer a metallic semantic association from sound alone.
