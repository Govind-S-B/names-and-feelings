import { type FeelingMix, type Impression } from "./feelings";
import { base, isVowel } from "./pronunciation";

export const DESIGN_VERSION = 3;
export const TYPE_TRAITS = ["edge", "weight", "flow", "bounce", "flourish", "openness"] as const;
export type TypeTraits = Record<(typeof TYPE_TRAITS)[number], number>;
export interface WordDesign {
  type: TypeTraits;
  paletteFeelings: FeelingMix;
  lightness: number;
  chroma: number;
  temperature?: number;
  labels: string[];
  cues: string[];
  association?: string;
}
const clamp = (n: number) => Math.max(0, Math.min(1, n));
// Bounded English associations, not a dictionary or an invented-name translation.
// Exact meanings carry more weight than suggestive fragments. See word-visual-research.md.
const ASSOCIATIONS: { pattern: RegExp; note: string; type?: Partial<TypeTraits>; lightness?: number; chroma?: number; temperature?: number }[] = [
  { pattern: /^poison$/i, note: "The English meaning adds danger; glamour is a possible contextual reading.", type: { edge: .65, weight: .65, flourish: .65, bounce: .15 }, lightness: .25, chroma: .65 },
  { pattern: /^solace$/i, note: "The English meaning adds comfort after distress, with a possible undertone of loss.", type: { flow: .7, flourish: .45, bounce: .1 }, lightness: .88, chroma: .18, temperature: .65 },
  { pattern: /^(clang|clank|forge|flint|steel)/i, note: "This opening can evoke metal, impact or making; it is a lexical echo, not an etymology.", type: { edge: .85, weight: .85, bounce: .15, flourish: .1 }, lightness: .36, chroma: .3, temperature: .2 },
  { pattern: /^(lumin|lumen|lumor|auror|glow)/i, note: "The spelling may evoke light or aurora; that reading adds luminosity to the sound.", type: { openness: .85, flourish: .65 }, lightness: .91, chroma: .38 },
  { pattern: /^(moss|fern|grove|cedar|bloom)/i, note: "A recognizable plant-related opening suggests an organic reading; invented extensions remain ambiguous.", type: { edge: .2, flow: .7, flourish: .45 }, lightness: .78, chroma: .3, temperature: .45 },
  { pattern: /^(ember|cinder)/i, note: "The opening can evoke glowing heat or ash.", type: { weight: .65, bounce: .2 }, lightness: .45, chroma: .6, temperature: .95 },
  { pattern: /vex$/i, note: "The ending resembles vex, meaning to annoy; sharpness can also read as irritation.", type: { edge: .9, flow: .15, flourish: .1 }, lightness: .4, chroma: .68 },
  { pattern: /^(velvet|velour)$/i, note: "The material meaning adds softness and depth.", type: { flow: .8, flourish: .8, bounce: .1 }, lightness: .3, chroma: .28, temperature: .7 },
];

// Design heuristics grounded in observable word features. Coefficients are not
// listener-study estimates, and the research projection in Impression is untouched.
export function wordDesign(p: Impression, interpretation: FeelingMix = p.feelings): WordDesign {
  const phones = p.phones.map(base), consonants = phones.filter(x => !isVowel(x)), vowels = phones.filter(isVowel);
  const fraction = (items: string[], pattern: RegExp) => items.filter(x => pattern.test(x)).length / Math.max(1, items.length);
  const liquids = fraction(consonants, /^(L|R)$/), nasals = fraction(consonants, /^(M|N|NG)$/);
  const stops = fraction(consonants, /^(P|B|T|D|K|G|CH|JH)$/), hiss = fraction(consonants, /^(S|Z|F|V|SH|ZH)$/);
  const back = fraction(vowels, /^(AA|AO|OW|UW|UH)$/), front = fraction(vowels, /^(IY|IH|EH|EY)$/);
  const open = Number(isVowel(phones.at(-1)!));
  const clusters = phones.slice(1).filter((x, i) => !isVowel(x) && !isVowel(phones[i])).length;
  const repetition = (consonants.length - new Set(consonants).size) / Math.max(1, consonants.length);
  const letters = [...p.word.toLowerCase()].filter(x => /[a-z]/.test(x));
  const doubledStop = /([pbtdkg])\1/i.test(p.word);
  const doubledLetter = /([a-z])\1/i.test(p.word);
  const doubledBuzz = /zz/i.test(p.word);
  const hush = fraction(consonants, /^(SH|TH|F)$/);
  const repeatedStops = consonants.filter(x => /^(P|B|T|D|K|G)$/.test(x));
  const stopRepetition = (repeatedStops.length - new Set(repeatedStops).size) / Math.max(1, repeatedStops.length);
  const corners = fraction(letters, /^[kvwxyz]$/), curves = fraction(letters, /^[bcdoqs]$/);
  const type: TypeTraits = {
    edge: clamp(.25 * p.axes.edge + .5 * stops + .24 * hiss + .14 * clusters + .25 * corners - .1 * open),
    weight: clamp(.35 * p.axes.weight + .3 * back + .25 * fraction(consonants, /^(B|D|G)$/) + .14 * (1 - open) + .1 * clusters),
    flow: clamp(.15 + .65 * liquids + .25 * nasals + .12 * open - .2 * clusters - .15 * stops),
    bounce: clamp(.12 + .3 * stopRepetition + .42 * Number(doubledStop) + .22 * Number(doubledBuzz) + .07 * Number(doubledLetter && !doubledStop && !doubledBuzz) + .35 * stops * open + .15 * curves + .08 * (vowels.length <= 3 ? 1 : 0) - .14 * clusters - .2 * hush),
    flourish: clamp(.12 + .48 * liquids + .12 * (vowels.length >= 3 ? 1 : 0) + .12 * fraction(vowels, /^(AY|EY|OW)$/) - .15 * clusters - .15 * Number(doubledStop)),
    openness: clamp(.25 + .4 * front + .2 * open + .2 * p.axes.brightness - .15 * clusters),
  };
  const cues = [
    `${consonants.filter(x => /^(P|B|T|D|K|G|CH|JH)$/.test(x)).join(" · ") || "Few stop sounds"}: ${stops > .45 ? "repeated attacks favor a firmer type structure" : "attacks are balanced with softer sounds"}.`,
    `${open ? "A vowel ending" : "A consonant ending"}, ${vowels.length} vowel beats${clusters ? ` and ${clusters} consonant cluster${clusters === 1 ? "" : "s"}` : ""} shape the rhythm.`,
  ];
  if (corners > .15) cues.push("Angular letters add a visible edge alongside the spoken reading.");
  if (doubledLetter) cues.push("Doubled letters add a visibly repeated beat; they do not necessarily lengthen the spoken consonant.");
  if (repetition > .2) cues.push("Repeating sounds add rhythm: nasals sustain it, while stops interrupt it.");
  if (liquids > .4) cues.push("Liquid L/R sounds suggest a more flowing wordmark; this does not automatically imply a serif.");
  let lightness = clamp(.98 - .55 * type.weight - .3 * type.edge + .1 * type.openness);
  let chroma = clamp(.12 + .65 * type.bounce + .22 * type.edge - .12 * type.flourish);
  const association = ASSOCIATIONS.find(a => a.pattern.test(p.word));
  if (association) {
    for (const [trait, target] of Object.entries(association.type ?? {})) {
      const key = trait as keyof TypeTraits;
      type[key] = .25 * type[key] + .75 * target;
    }
    lightness = association.lightness ?? lightness;
    chroma = association.chroma ?? chroma;
  }
  if (doubledStop) type.weight = clamp(type.weight + .18);
  // Personal interpretation is a deliberate adjustment to this word's reading,
  // not the search mix. Equal copies of the reading cause no change.
  const delta = (f: keyof FeelingMix) => (interpretation[f] ?? p.feelings[f]) - p.feelings[f];
  type.edge = clamp(type.edge + .6 * delta("crisp") + .25 * delta("future") - .4 * delta("round"));
  type.weight = clamp(type.weight + .6 * delta("bold") + .4 * delta("grounded") - .4 * delta("airy"));
  type.flow = clamp(type.flow + .6 * delta("lyrical") + .25 * delta("calm"));
  type.bounce = clamp(type.bounce + .7 * delta("playful") - .3 * delta("calm"));
  type.flourish = clamp(type.flourish + .4 * delta("lyrical") + .3 * delta("mystic"));
  type.openness = clamp(type.openness + .6 * delta("airy"));
  lightness = clamp(lightness + .4 * delta("airy") - .4 * delta("mystic") - .25 * delta("bold"));
  chroma = clamp(chroma + .5 * delta("playful") + .3 * delta("bold") - .3 * delta("calm"));
  // Match the visual library to salient word structure, not the generator's
  // correlated ten-feeling projection. This is an editorial design translation.
  const paletteFeelings: FeelingMix = {};
  // Only distinctive cues enter the color brief. Broad round/calm defaults
  // previously overwhelmed every name and always selected the same pinks.
  if (type.bounce > .42) paletteFeelings.playful = clamp(type.bounce * 1.7);
  if (type.bounce < .25) paletteFeelings.calm = .9;
  if (type.openness > .62) paletteFeelings.airy = .9;
  if (type.flourish > .5) paletteFeelings.lyrical = .9;
  if (type.weight > .55) paletteFeelings.grounded = .85;
  if (type.edge > .45) paletteFeelings.crisp = clamp(type.edge * 1.35);
  if (hush > 0) {
    paletteFeelings.calm = .95; paletteFeelings.airy = .85;
    cues.push("Breathy SH/TH/F sounds suggest a quiet, open composition.");
  }
  if (vowels.includes("UW") && nasals > .4 && !stops) { paletteFeelings.calm = .8; paletteFeelings.mystic = .65; }
  if (doubledBuzz) {
    paletteFeelings.playful = .9; paletteFeelings.bold = .65;
    cues.push("Written zz adds a fizzy visual edge; a stronger accent can express it.");
  }
  if (type.bounce > .42) cues.push("Interrupted or repeated beats support a brighter accent; sustained nasals alone do not imply bounce.");
  if (!Object.keys(paletteFeelings).length) paletteFeelings.calm = .7;
  for (const f of Object.keys(interpretation) as (keyof FeelingMix)[]) {
    if (Math.abs(delta(f)) > 0) paletteFeelings[f] = clamp((paletteFeelings[f] ?? .5) + delta(f));
  }
  const labels = [
    ["Angular", type.edge], ["Substantial", type.weight], ["Flowing", type.flow],
    ["Bouncy", type.bounce], ["Expressive", type.flourish], ["Open", type.openness],
  ] as [string, number][];
  return { type, paletteFeelings, lightness, chroma, temperature: association?.temperature ?? clamp(.5 + .35 * back + .15 * nasals - .3 * front - .15 * corners), association: association?.note, cues, labels: labels.sort((a,b) => b[1]-a[1]).slice(0,2).map(x => x[0]) };
}
export function typeFit(target: TypeTraits, face: TypeTraits) {
  return 1 - TYPE_TRAITS.reduce((sum, key) => sum + (target[key] - face[key]) ** 2, 0) / TYPE_TRAITS.length;
}
