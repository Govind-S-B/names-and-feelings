Showing 1 of 73 activities (limited to 1)

I read the three screenshots and checked the palette and font names against the v2 catalogues. What the screenshots show:
- **Future:** every name (Zuvenex, Vizorex, Pevitox, Tirezix and the rest) sits on a pale mint or cream canvas, nearly all in Salt & coral, set in reading serifs or a slab mono.
- **Airy and lyrical:** Antique rose with a serif covers more than half the cards, and Violet night repeats the same way.

The future board is mainly a **pool** failure: reading serifs and pale bookstore palettes are allowed into that mood at all. Better scoring wouldn't fix it.

```json
{
  "calm": {
    "palettes": ["Sage linen", "Sea glass", "Lavender stone", "Clear sky", "Sandstone", "Forest ink", "Plum dusk"],
    "fonts": ["dm-sans", "figtree", "source-sans-3", "cabin", "plus-jakarta-sans", "newsreader", "literata", "crimson-pro", "lora"],
    "direction": "Still water. Low chroma and small tonal steps, with unhurried humanist sans or quiet reading serifs. Ranges from overcast linen to clear morning; the dark variants read as dusk, never night."
  },
  "airy": {
    "palettes": ["Glacier", "Clear sky", "Salt & coral", "Sea glass", "Pink lemonade", "Electric blue"],
    "fonts": ["raleway", "urbanist", "sora", "plus-jakarta-sans", "lato", "open", "quicksand", "cormorant-garamond"],
    "direction": "High pale sky. Near-white canvases, light-to-medium weights, open counters, wide spacing, and one bright accent like a kite. The Electric blue variant is a stratosphere: thin and luminous."
  },
  "lyrical": {
    "palettes": ["Antique rose", "Lavender stone", "Apricot sage", "Plum dusk", "Burgundy silk", "Violet night"],
    "fonts": ["eb-garamond", "cormorant-garamond", "alegreya", "spectral", "playfair-display", "yeseva-one", "editorial", "organic", "caveat"],
    "direction": "Song and ink. Literary, calligraphic or display serifs, with handwriting as a rare grace note. Warm paper by day; wine, plum and dusk by night. The day/night split should be real, not blush everywhere."
  },
  "playful": {
    "palettes": ["Sorbet", "Pink lemonade", "Poolside", "Apricot sage", "Salt & coral", "Meadow", "Violet glow"],
    "fonts": ["fredoka", "bricolage-grotesque", "righteous", "comfortaa", "curious", "space-mono", "kalam", "patrick-hand", "pacifico"],
    "direction": "Fair-weather fun. Saturated candy canvases, plump, quirky or hand-drawn forms, and cheeky accents. Restraint is the failure here."
  },
  "bold": {
    "palettes": ["Midnight gold", "Cobalt yellow", "Burgundy silk", "Forest ink", "Brick & parchment", "Violet glow", "Salt & coral"],
    "fonts": ["anton", "bebas-neue", "oswald", "archivo-narrow", "league-spartan", "montserrat", "unbounded", "playfair-display", "bodoni-moda"],
    "direction": "Storm front. Deep or high-contrast fields, heavy condensed or fat-face display, and one loud accent. A poster, not a page. Fat-face serifs are the elegant-bold option, condensed faces the athletic one."
  },
  "grounded": {
    "palettes": ["Olive cream", "Ochre field", "Forest red", "Sage linen", "Sandstone", "Burgundy silk", "Forest ink", "Forest after dark"],
    "fonts": ["bitter", "zilla-slab", "roboto-slab", "arvo", "eczar", "organic", "literata", "work-sans", "cabin", "archivo-narrow"],
    "direction": "Earth and timber. Warm neutrals, olive, ochre and brick; slabs and sturdy serifs. Matte and crafted, with the weight sitting low. Dark variants are forest floor, not night sky."
  },
  "crisp": {
    "palettes": ["Salt & coral", "Clear sky", "Glacier", "Brick & parchment", "Sea glass", "Electric blue", "Cobalt yellow"],
    "fonts": ["precise", "ibm-plex-mono", "jetbrains-mono", "dm-sans", "karla", "outfit", "sora", "spectral", "bodoni-moda"],
    "direction": "Frosty clear morning. Cool whites, sharp terminals, tight spacing, one clean signal colour. Precise rather than cold. Hairline serifs are allowed only when they're the sharp kind."
  },
  "round": {
    "palettes": ["Apricot sage", "Pink lemonade", "Sorbet", "Olive cream", "Sea glass", "Poolside", "Plum dusk"],
    "fonts": ["fredoka", "quicksand", "comfortaa", "soft", "poppins", "outfit", "dosis", "righteous", "zilla-slab", "yeseva-one"],
    "direction": "Soft warm front. Plump geometry, round terminals, warm pastels. Dark variants are velvety, never sharp. Rounded slabs and ball-terminal serifs keep the mood from being only sans."
  },
  "mystic": {
    "palettes": ["Violet night", "Plum dusk", "Forest after dark", "Burgundy silk", "Electric blue", "Violet glow", "Lavender stone"],
    "fonts": ["cormorant-garamond", "yeseva-one", "editorial", "bodoni-moda", "eczar", "syne", "organic", "playfair-display"],
    "direction": "Fog and starlight. Mostly deep canvases with luminous pale ink, and high-contrast or slightly uncanny display faces. The light variant is pale mist (Lavender stone), not blush. Interpretations run from occult serif to strange modern (Syne)."
  },
  "future": {
    "palettes": ["Electric blue", "Cobalt yellow", "Midnight gold", "Violet glow", "Glacier", "Forest after dark", "Salt & coral"],
    "fonts": ["audiowide", "unbounded", "syne", "sora", "outfit", "precise", "space-mono", "ibm-plex-mono", "jetbrains-mono", "league-spartan", "bebas-neue"],
    "direction": "No reading serifs. Four interpretations: clinical (Glacier or Salt & coral with sora, outfit or ibm-plex-mono), electric (Electric blue or Violet glow with audiowide or unbounded), sculptural (Midnight gold or Forest after dark with syne or league-spartan), industrial (Cobalt yellow with bebas-neue or jetbrains-mono)."
  }
}
```

I left out Coral signal, Blue workshop, Terracotta studio, Rose pop and Blue slate. They all put pure black ink on a mid-tone canvas, which is the muddy look. If you want them back, use them only with a role order that puts their light colour on the canvas.

## Mapping word anatomy to weather within a mood

- **Light vs. dark is the first and strongest lever.** Words that are open, vowel-final, front-vowelled and sonorant-rich get the pale version of the climate. Words that are closed, use voiced stops, have back vowels, or are dense get the deep version. Within lyrical, Liwesio stays daylight and Gonvardo-like names go to wine and dusk. This needs no claims about hue.
- **Role inversion counts as weather, not a new climate.** Several pool palettes have a coherent day form and night form (for example Sea glass and Forest after dark, Lavender stone and Plum dusk). Let the word's weight choose between them, so the board varies in tone while staying in one family.
- **Letter anatomy chooses the face within a pool.**
  - Names heavy in x, z, k, v and closed endings get condensed, mono or angular faces.
  - Names heavy in o, m, u, l and open endings get rounded, ball-terminal or calligraphic faces.
  - Long names of four syllables or more want narrower or lighter faces. Short names of five or six letters can carry wide, heavy display faces such as Unbounded or Anton.
- **Rhythm sets accent intensity and area.** Dense stops and sibilants call for a saturated accent with more of it on the card. Smooth sonorant runs call for a muted accent, with the support colour doing more of the work. This varies the cards inside one palette family.
- **Similar names should converge, but along axes they really differ on.** The -ex/-ix future set will share a climate. Separate them by vowel frontness (Tivivox vs. Zuvenex), by opening letter (T/K vs. Z/V), and by length, using tone and face rather than invented hue changes.
- **Pool hygiene matters more than score tuning, and a dominant palette is a warning sign.** If one palette takes more than about a third of a board, the word features aren't separating names. Treat that as a diagnostic, not a quota. Check every palette × font combination within each pool once, offline, for coherence. A face and a palette can each belong in a mood and still clash with each other.
