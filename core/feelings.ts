import constants from "./constants.json";
import { runs, unit, type Unit } from "./grammar";
import {
  base,
  isVowel,
  validatePhones,
  type Pronunciation,
} from "./pronunciation";
import { soundEvidence } from "./sound-evidence";

export const FEELING_VERSION = "impressions-4-articulation-lexicon-4b0f7f9";
export const FEELINGS = [
  "calm",
  "airy",
  "lyrical",
  "playful",
  "bold",
  "grounded",
  "crisp",
  "round",
  "mystic",
  "future",
] as const;
export type Feeling = (typeof FEELINGS)[number];
export type FeelingMix = Partial<Record<Feeling, number>>;
export type Spectrum = Record<Feeling, number>;
export const AXES = [
  "activity",
  "weight",
  "edge",
  "flow",
  "brightness",
  "novelty",
] as const;
export type Axes = Record<(typeof AXES)[number], number>;
export const DESCRIPTIONS: Record<Feeling, string> = {
  calm: "Quiet, gentle, unhurried",
  airy: "Light, open, spacious",
  lyrical: "Flowing, melodic, expressive",
  playful: "Bouncy, curious, lighthearted",
  bold: "Forceful, assertive, present",
  grounded: "Solid, steady, substantial",
  crisp: "Precise, bright, sharply defined",
  round: "Soft-edged, full, embracing",
  mystic: "Veiled, unusual, atmospheric",
  future: "Electric, angular, unfamiliar",
};
const clamp = (n: number) => Math.max(0, Math.min(1, n));
export function validateMix(value: unknown): asserts value is FeelingMix {
  if (
    !value ||
    typeof value !== "object" ||
    Array.isArray(value) ||
    Object.entries(value).some(
      ([k, v]) =>
        !FEELINGS.includes(k as Feeling) ||
        typeof v !== "number" ||
        !Number.isFinite(v) ||
        v < 0 ||
        v > 1,
    ) ||
    !Object.values(value).some((v) => Number(v) > 0)
  )
    throw new Error("Choose at least one feeling, with strengths from 0 to 1.");
}
export function strongest(mix: FeelingMix, count = 3): [Feeling, number][] {
  return FEELINGS.map((f) => [f, mix[f] ?? 0] as [Feeling, number])
    .filter(([, n]) => n > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, count);
}
// These descriptive labels are design hypotheses, not psychological probability classes.
export function spectrumOf(a: Axes): Spectrum {
  const {
    activity: e,
    weight: w,
    edge: s,
    flow: f,
    brightness: b,
    novelty: n,
  } = a;
  return {
    calm: clamp(0.6 * (1 - e) + 0.25 * f + 0.15 * (1 - s)),
    airy: clamp(0.65 * (1 - w) + 0.2 * b + 0.15 * f),
    lyrical: clamp(0.7 * f + 0.2 * (1 - s) + 0.1 * (1 - e)),
    playful: clamp(0.35 * b + 0.3 * e + 0.2 * (1 - w) + 0.15 * n),
    bold: clamp(0.4 * e + 0.4 * w + 0.2 * s),
    grounded: clamp(0.65 * w + 0.2 * (1 - n) + 0.15 * (1 - e)),
    crisp: clamp(0.65 * s + 0.25 * b + 0.1 * (1 - f)),
    round: clamp(0.6 * (1 - s) + 0.25 * w + 0.15 * f),
    mystic: clamp(0.45 * n + 0.35 * (1 - b) + 0.2 * f),
    future: clamp(0.45 * n + 0.3 * s + 0.25 * e),
  };
}
export interface Impression {
  word: string;
  axes: Axes;
  feelings: Spectrum;
  phones: string[];
  source: string;
  cues: string[];
  uncertainty: string[];
  version: string;
  research: ReturnType<typeof soundEvidence>;
}
// English phone categories extend analysis beyond the generator's spelling grammar.
const soundOf: Record<string, string> = {
  ...Object.fromEntries(
    Object.entries(constants.consonant_phones).map(([s, p]) => [p, s]),
  ),
  AA: "a",
  AE: "a",
  AH: "a",
  AO: "o",
  AW: "a",
  AY: "i",
  EH: "e",
  ER: "r",
  EY: "e",
  IH: "i",
  IY: "i",
  OW: "o",
  OY: "o",
  UH: "u",
  UW: "u",
  DH: "th",
  NG: "n",
  Y: "w",
  ZH: "sh",
};
export function impression(
  word: string,
  reading: Pick<Pronunciation, "phones" | "source">,
): Impression {
  if (!word.trim() || word.length > 80 || /[\p{C}\p{Zl}\p{Zp}]/u.test(word))
    throw new Error("Use a printable name of 1–80 characters.");
  validatePhones(reading.phones);
  const phones = reading.phones.map(base),
    sound = constants.sound as Record<string, number[]>;
  const mean = new Array(7).fill(0);
  let mass = 0;
  phones.forEach((p, i) => {
    const coeff = sound[soundOf[p]];
    const weight = i === 0 ? 1.35 : i === phones.length - 1 ? 1.15 : 1;
    for (let j = 0; j < 7; j++) mean[j] += (coeff?.[j] ?? 0) * weight;
    mass += weight;
  });
  const consonants = phones.filter((p) => !isVowel(p)),
    sonorants = consonants.filter((p) => /^(L|R|M|N|NG|W|Y)$/.test(p)).length,
    stops = consonants.filter((p) => /^(P|T|K|B|D|G|CH|JH)$/.test(p)).length,
    clusters = phones
      .slice(1)
      .filter((p, i) => !isVowel(p) && !isVowel(phones[i])).length,
    open = isVowel(phones.at(-1)!),
    repeated = consonants.length - new Set(consonants).size;
  const scale = (j: number) => clamp(0.5 + (0.72 * mean[j]) / mass);
  const axes: Axes = {
    activity: scale(0),
    weight: scale(1),
    edge: clamp(scale(3) + (open ? -0.035 : 0.035)),
    flow: clamp(
      0.35 +
        (0.5 * sonorants) / Math.max(1, consonants.length) -
        (0.22 * stops) / Math.max(1, consonants.length) +
        (open ? 0.05 : 0),
    ),
    brightness: scale(5),
    novelty: clamp(scale(2) + 0.04 * clusters + 0.025 * repeated),
  };
  const research = soundEvidence(reading.phones);
  if (!research.gaps.length) {
    const value = (dimension: string) =>
      research.scales.find((s) => s.dimension === dimension)!.score!;
    axes.activity = clamp(
      0.5 - 0.75 * value("Exciting-Calming"),
    );
    axes.weight = clamp(0.5 - 0.75 * value("Heavy-Light"));
    axes.edge = clamp(
      0.5 - 0.65 * value("Sharp-Round") + (open ? -0.035 : 0.035),
    );
    axes.flow = clamp(
      0.5 +
        0.75 * value("Abrupt-Continuous") +
        (open ? 0.05 : 0),
    );
    axes.novelty = clamp(
      0.5 + 0.75 * value("Ordinary-Unique") + 0.025 * repeated,
    );
  }
  // Category averages lose position: a stop cluster can remain salient inside
  // an otherwise flowing word. This structural correction is a design heuristic,
  // kept separate from the unchanged research projection returned below.
  const firm = (phone: string) => /^(P|T|K|B|D|G|V|Z|CH|JH)$/.test(phone);
  const firmClusters = phones.slice(1).filter((phone, i) =>
    !isVowel(phone) && !isVowel(phones[i]) && (firm(phone) || firm(phones[i])),
  ).length;
  const firmOnset = firm(phones[0]) && !isVowel(phones[1] ?? "AA");
  const articulation = clamp(
    0.28 * firmClusters + 0.24 * Number(firmOnset) +
    0.14 * Number(firm(phones.at(-1)!)) +
    0.12 * Number(firmClusters > 0 && firm(phones[0])),
  );
  axes.activity = clamp(axes.activity + 0.4 * articulation);
  axes.weight = clamp(axes.weight + 0.25 * articulation);
  axes.edge = clamp(axes.edge + 0.3 * articulation);
  axes.flow = clamp(axes.flow - 0.35 * articulation);
  const cues: string[] = [];
  if (articulation)
    cues.push("Firm consonant clusters and closures add weight and sharper attacks, even when the vowels and liquid sounds flow. This positional adjustment is a design heuristic.");
  if (sonorants)
    cues.push(
      `${consonants.filter((p) => /^(L|R|M|N|NG|W|Y)$/.test(p)).join(" · ")} add continuous, softer sound cues.`,
    );
  if (stops)
    cues.push(
      `${consonants.filter((p) => /^(P|T|K|B|D|G|CH|JH)$/.test(p)).join(" · ")} add closure and attack; they can coexist with softness.`,
    );
  if (phones.some((p) => /^(IH|IY|EH|EY)$/.test(p)))
    cues.push(
      "Front vowel sounds suggest lightness and brightness in some sound-symbolism studies.",
    );
  if (phones.some((p) => /^(OW|UW|UH|AO)$/.test(p)))
    cues.push("Rounded/back vowel sounds suggest fullness and roundedness.");
  cues.push(
    open
      ? "A vowel ending leaves the word open."
      : "A consonant ending gives the word a more definite finish.",
  );
  return {
    word,
    axes,
    feelings: spectrumOf(axes),
    phones: reading.phones,
    source: reading.source,
    cues,
    version: FEELING_VERSION,
    research,
    uncertainty: [
      "Sound-based estimates; not measured listener ratings.",
      "Meaning, language, existing brands and personal memories can change the impression.",
      ...(reading.source.includes("assumption")
        ? [
            "This pronunciation is an assumption. Try a different reading before choosing.",
          ]
        : []),
    ],
  };
}
export function phonesOfUnits(parts: Unit[]) {
  const cons = constants.consonant_phones as Record<string, string>,
    vowels = constants.vowel_phones as Record<string, string>;
  return parts.flatMap((p) =>
    p.sounds.map((s) => (p.vowel ? vowels : cons)[s]),
  );
}
export function generatedImpression(word: string): Impression {
  const parts = runs(word.toLowerCase()).map((p) => unit(p.position, p.text));
  if (parts.some((p) => !p))
    throw new Error("This spelling needs a confirmed pronunciation.");
  return impression(word, {
    phones: phonesOfUnits(parts as Unit[]),
    source: "Generator reading assumption",
  });
}
// Targets and readings use the same scale. Missing qualities are unconstrained;
// a complete word profile can therefore be reused without changing what its values mean.
export function feelingFit(spectrum: Spectrum, mix: FeelingMix): number {
  let distance = 0,
    count = 0;
  for (const f of FEELINGS)
    if (mix[f] !== undefined) {
      distance += (spectrum[f] - mix[f]!) ** 2;
      count++;
    }
  return count ? Math.exp(-2 * Math.sqrt(distance / count)) : 0;
}
export function mixToSettings(mix: FeelingMix) {
  validateMix(mix);
  const selected = strongest(mix, 2),
    total = selected.reduce((s, [, v]) => s + v, 0);
  return {
    mood: selected[0][0],
    ...(selected[1]
      ? { blend: `${selected[1][0]}:${selected[1][1] / total}` }
      : {}),
    feelingTarget: { ...mix },
  };
}
