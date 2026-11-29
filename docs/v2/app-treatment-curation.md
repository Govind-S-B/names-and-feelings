Showing 1 of 64 activities (limited to 1)

I read both libraries and the pilot manifest. Below is one complete treatment for each of the 24 names. I used only light canvases (Sorbet's bright yellow included) or deep canvases with pale ink. None of these palettes uses a black ink. The one role reorder is on Apricot sage, `[0,2,1,3]`, which makes the coral the accent instead of the pale olive.

```json
[
{"name":"Wurona","fontId":"quicksand","paletteName":"Sea glass","cue":"All-sonorant, round 'w-u-r-o' gets airy rounded letters on a calm pale green. Rhymes with 'corona'."},
{"name":"Dumuna","fontId":"fredoka","paletteName":"Apricot sage","roleOrder":[0,2,1,3],"cue":"Plump repeated 'u' suits Fredoka; warm apricot with a coral accent keeps it cuddly."},
{"name":"Maloten","fontId":"literata","paletteName":"Sage linen","cue":"Liquid start and closed '-ten' sit between flowing and plain; a quiet reading serif on sage linen."},
{"name":"Mersulo","fontId":"eb-garamond","paletteName":"Antique rose","cue":"Smooth m-r-s-l run with an open '-lo' gets a flowing traditional serif on warm rose paper."},
{"name":"Ludimola","fontId":"comfortaa","paletteName":"Pink lemonade","cue":"Bouncy, liquid four syllables; a round geometric face with a pink accent and burgundy ink."},
{"name":"Farenulo","fontId":"cormorant-garamond","paletteName":"Antique rose","cue":"Long liquid run, unhurried; a lighter, airier serif than Mersulo, same warm family."},
{"name":"Vomard","fontId":"archivo-narrow","paletteName":"Midnight gold","cue":"Heavy closed '-ard' gets compact, sturdy type on deep navy. 'Vom-' reads as vomit; flag."},
{"name":"Zumban","fontId":"bricolage-grotesque","paletteName":"Sorbet","cue":"Buzzy 'Z' plus bouncy 'mb'; a chunky, lively grotesk on bright yellow with a pink accent. Very close to 'Zumba'."},
{"name":"Dovevan","fontId":"newsreader","paletteName":"Sea glass","cue":"Soft doubled 'v' sounds feel gentle; a calm reading serif on pale sea-green."},
{"name":"Stagren","fontId":"barlow-condensed","paletteName":"Forest ink","cue":"'St-' cluster and hard 'g-r' get compact grotesk, pale on deep forest green."},
{"name":"Zaproban","fontId":"precise","paletteName":"Cobalt yellow","cue":"'Zap' plus stacked plosives feel quick and mechanical; a technical geometric face on cobalt with a yellow accent."},
{"name":"Gonvardo","fontId":"bitter","paletteName":"Burgundy silk","cue":"Voiced, weighty g/v/d and back vowels get a solid slab serif, pale on deep burgundy."},
{"name":"Seflic","fontId":"ibm-plex-mono","paletteName":"Clear sky","cue":"Hissing s/f and a clipped '-ic' read technical; mono on a pale cool blue."},
{"name":"Tivebi","fontId":"space-mono","paletteName":"Salt & coral","cue":"Small front vowels with light stops feel perky; quirky mono with a coral accent. 'Tive' can read as 'TV'."},
{"name":"Caftena","fontId":"archivo-narrow","paletteName":"Ochre field","cue":"Dry, compact k/f/t; the ochre comes from the 'caf-' (coffee) echo, which is semantic, not phonetic."},
{"name":"Stesani","fontId":"plus-jakarta-sans","paletteName":"Glacier","cue":"Clean repeated s/t softened by an open '-i'; a crisp, airy sans on pale cyan."},
{"name":"Lisicato","fontId":"spectral","paletteName":"Salt & coral","cue":"Light, ticking s/k/t, precise but musical; a crisp serif with a coral accent."},
{"name":"Trifisha","fontId":"karla","paletteName":"Brick & parchment","cue":"Crisp 'Tr-' turning swishy; a lively grotesk on parchment with a brick accent. 'Fish' is visible."},
{"name":"Ovulan","fontId":"quicksand","paletteName":"Sea glass","cue":"Round vowels and soft v/l, same family as Wurona. 'Ovul-' suggests ovulation; flag."},
{"name":"Orovys","fontId":"yeseva-one","paletteName":"Forest after dark","cue":"Two round 'o's and a mythic '-ys'; a round display serif in pale ink on near-black green."},
{"name":"Vathira","fontId":"cormorant-garamond","paletteName":"Violet night","cue":"Breathy 'th' and a fantasy rhythm; a fine serif in lilac on deep violet."},
{"name":"Larasen","fontId":"lora","paletteName":"Lavender stone","cue":"Gentle liquid l-r with an ordinary, surname-like feel; a steady reading serif with indigo ink."},
{"name":"Subaroly","fontId":"fredoka","paletteName":"Apricot sage","roleOrder":[0,2,1,3],"cue":"Bouncy b-r-l with round vowels, same family as Dumuna. Strong 'Subaru' echo."},
{"name":"Molunary","fontId":"cormorant-garamond","paletteName":"Plum dusk","cue":"Only soft sonorants; the night-indigo palette comes from visible 'lunar', which is semantic."}
]
```

**Cautions for exemplar retrieval:**
- **Retrieval carries sound and shape, not meaning.** Two hues came from the meaning of a word, not its sound: Caftena's ochre (coffee) and Molunary's night indigo (lunar). A sound-alike neighbour such as "Kaptena" or "Molunery" would inherit those hues with no reason behind them. Mark both anchors as *semantic*. Either let neighbours inherit only their type and light/dark structure, or exclude the two from hue retrieval.
- **Hazard readings don't transfer.** Vomard, Ovulan, Subaroly, Zumban and Wurona are flagged for their own spelling. Neighbours need their own check, which the retrieval can't provide.
- **Palettes I avoided:** Poolside, Coral signal, Blue workshop, Terracotta studio, Meadow, Rose pop and Blue slate. They have mid-tone canvases and four of them use pure black ink, which produces the muddy look. Exclude them as canvases, or give each one a role order that puts its light colour on the canvas.
- **Cobalt yellow:** its support colour (#003566) is almost the same as the canvas, so it barely shows. This is fine for a wordmark card, but don't rely on the support colour being visible.

## Corrections before integration

Showing 1 of 66 activities (limited to 1)

Here are both replacements, chosen from sound and letter shape only.

```json
[
{"name":"Caftena","fontId":"spectral","paletteName":"Brick & parchment","cue":"Hard k/f/t gives crisp edges and the open '-ena' softens the ending, so a sharp-cut reading serif on light parchment fits, with a firm brick accent."},
{"name":"Molunary","fontId":"eb-garamond","paletteName":"Antique rose","cue":"Only soft sonorants (m-l-n-r) and rounded vowels over four syllables, so a flowing traditional serif on a light warm canvas fits, in the same sound family as Mersulo."}
]
```

- **Caftena:** Spectral follows the blind-image preference for a serif over a condensed face, but it's the crisp kind, which suits the stops. Brick & parchment keeps the structure light with a warm accent. That choice is editorial and coherent, and doesn't rely on what the word means.
- **Molunary:** it now matches Mersulo's treatment on purpose, because the two sound alike. That gives retrieval a consistent "soft sonorant" anchor instead of a dark outlier.
