import examples from "./identity-examples.json";
import { base, isVowel } from "./pronunciation";
import { runs, traits, unit, type Unit } from "./grammar";
import type { Impression } from "./feelings";
import { PALETTE_LIBRARY, contrast, type Palette } from "./palette";

export const TREATMENT_VERSION = 5;
// Six independent LEX-ICON inputs, rather than counting its correlated scales as
// separate evidence. Uncovered phones stay unknown; they are not silently zeroed.
function category(phone: string) {
  if (/^(L|R|M|N|NG|W|Y)$/.test(phone)) return 0;
  if (/^(V|DH|Z|ZH)$/.test(phone)) return 1;
  if (/^(F|S|SH|TH|HH)$/.test(phone)) return 2;
  if (/^(P|T|K)$/.test(phone)) return 3;
  if (/^(B|D|G)$/.test(phone)) return 4;
  if (/^(IY|EY|IH|EH|AE)$/.test(phone)) return 5;
  if (/^(AA|OW|AO|UH|UW)$/.test(phone)) return 6;
  return 7;
}
function description(word: string, reading: string[]) {
  const phones = reading.map(base), counts = Array(8).fill(0) as number[];
  for (const phone of phones) counts[category(phone)]++;
  const lexicon = [...counts.slice(0, 5), counts[5] - counts[6], counts[7]].map(n => n / phones.length);
  const letters = word.toLowerCase().replace(/[^a-z]/g, "");
  const pieces = letters ? runs(letters).map(r => unit(r.position, r.text)) : [];
  const grammar = pieces.length && pieces.every(Boolean) ? traits(pieces as Unit[]) : undefined;
  const fraction = (pattern: RegExp) => (letters.match(pattern)?.length ?? 0) / Math.max(1, letters.length);
  const stop = (phone: string) => /^(P|B|T|D|K|G|CH|JH)$/.test(phone);
  return { phones, lexicon,
    attack: [Number(phones.some(stop)), Number(!isVowel(phones[0]) && phones.length > 1 &&
      !isVowel(phones[1]) && (stop(phones[0]) || stop(phones[1]))), Number(stop(phones.at(-1)!))],
    rhythm: [Math.min(5, phones.filter(isVowel).length) / 5,
      Math.min(3, phones.findIndex(isVowel)) / 3, Number(isVowel(phones.at(-1)!)),
      Math.min(3, phones.slice(1).filter((p, i) => !isVowel(p) && !isVowel(phones[i])).length) / 3],
    shape: [Math.min(14, letters.length) / 14, fraction(/[bcdoq]/g), fraction(/[kvwxyz]/g),
      fraction(/[iltfj]/g), Number(/([a-z])\1/.test(letters))],
    grammar: grammar ? [grammar.echoC / phones.length, grammar.echoV / phones.length,
      Math.min(3, grammar.complexity) / 3, Math.min(2, grammar.redup) / 2,
      Math.min(3, grammar.digraphs) / 3] : undefined,
  };
}
const meanDifference = (a: number[], b: number[]) => a.reduce((sum, n, i) => sum + Math.abs(n - b[i]), 0) / a.length;
function phoneCost(a: string, b: string) {
  if (a === b) return 0;
  if (isVowel(a) !== isVowel(b)) return 1;
  if (category(a) === category(b) && category(a) !== 7) return .35;
  return .8;
}
// Order matters: Klana and Lanak have the same category averages, not the same attack.
function sequenceDistance(a: string[], b: string[]) {
  let row = b.map((_, i) => i + 1); row.unshift(0);
  for (let i = 0; i < a.length; i++) {
    const next = [i + 1];
    for (let j = 0; j < b.length; j++) next.push(Math.min(
      next[j] + 1, row[j + 1] + 1, row[j] + phoneCost(a[i], b[j]),
    ));
    row = next;
  }
  return row[b.length] / Math.max(a.length, b.length);
}
interface Example {
  name: string;
  phones: string[];
  fontId: string;
  paletteName: string;
  roleOrder: number[];
  cue: string;
}
const anchors = (examples as Example[]).map(example => ({ ...example, descriptor: description(example.name, example.phones) }));
export function treatmentFor(p: Impression) {
  const d = description(p.word, p.phones);
  const distance = (a: typeof anchors[number]) => {
    const e = a.descriptor;
    return .25 * Math.min(1, meanDifference(d.lexicon, e.lexicon) * 3.5) +
      .25 * sequenceDistance(d.phones, e.phones) + .1 * meanDifference(d.rhythm, e.rhythm) +
      .25 * d.attack.reduce((sum, n, i) => sum + Math.abs(n - e.attack[i]) * [.35, .45, .2][i], 0) +
      .1 * meanDifference(d.shape, e.shape) +
      (d.grammar && e.grammar ? .05 * meanDifference(d.grammar, e.grammar) : 0);
  };
  // shortcut: 24 editorial examples, not a trained perception model. Expand only
  // after held-out human review; no hashes or board quotas disguise unresolved ties.
  return anchors.reduce((best, a) => distance(a) < distance(best) ? a : best);
}

// Keep every fill inside its curated palette. Choose readable text from that
// same palette before considering neutral text for secondary color chips.
export function treatmentPalette(example: ReturnType<typeof treatmentFor>, feelings: Palette["feelings"]): Palette {
  const source = PALETTE_LIBRARY.find(p => p.name === example.paletteName)!;
  const [canvas, accent, support, preferredInk] = example.roleOrder.map(i => source.colors[i]);
  const inkOn = (background: string) => [preferredInk, ...source.colors, "#FFFFFF", "#171923"]
    .find(ink => contrast(ink, background) >= 4.5) ?? "#000000";
  const ink = inkOn(canvas);
  return { canvas, accent, support, ink, accentText: contrast(accent, canvas) >= 4.5 ? accent : ink,
    onAccent: inkOn(accent), onSupport: inkOn(support), feelings, variant: 0,
    note: `${source.name}: ${source.character}` };
}
