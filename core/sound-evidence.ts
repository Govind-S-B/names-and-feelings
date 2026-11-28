import coefficients from "./lexicon-coefficients.json";
import { base, validatePhones } from "./pronunciation";

export const EVIDENCE_SOURCE = "LEX-ICON / Sidhu et al. (2022)";
type Category =
  | "sonorants"
  | "voiced_fricatives"
  | "voiceless_fricatives"
  | "voiceless_stops"
  | "voiced_stops"
  | "front"
  | "back";
const original: Record<string, Category> = {
  L: "sonorants",
  M: "sonorants",
  N: "sonorants",
  V: "voiced_fricatives",
  DH: "voiced_fricatives",
  Z: "voiced_fricatives",
  F: "voiceless_fricatives",
  S: "voiceless_fricatives",
  SH: "voiceless_fricatives",
  P: "voiceless_stops",
  T: "voiceless_stops",
  K: "voiceless_stops",
  B: "voiced_stops",
  D: "voiced_stops",
  G: "voiced_stops",
  IY: "front",
  EY: "front",
  AA: "back",
  OW: "back",
};
// Explicit extrapolations to the same broad articulatory classes, absent from the study inventory.
const extensions: Record<string, Category> = {
  R: "sonorants",
  NG: "sonorants",
  W: "sonorants",
  Y: "sonorants",
  ZH: "voiced_fricatives",
  TH: "voiceless_fricatives",
  HH: "voiceless_fricatives",
  IH: "front",
  EH: "front",
  AE: "front",
  AO: "back",
  UH: "back",
  UW: "back",
};
export function soundEvidence(phones: string[]) {
  validatePhones(phones);
  const plain = phones.map(base),
    gaps = [...new Set(plain.filter((p) => !original[p] && !extensions[p]))],
    extended = [...new Set(plain.filter((p) => !original[p] && extensions[p]))];
  const categories = plain.map((p) => original[p] ?? extensions[p]);
  const scales = Object.entries(coefficients).map(([dimension, values]) => {
    const [left, right] = dimension.toLowerCase().split("-");
    // Do not score only the supported subset and pretend it describes the whole word.
    const score = gaps.length
      ? null
      : categories.reduce(
          (sum, c) => sum + (c === "back" ? -values.front : values[c]),
          0,
        ) / categories.length;
    return {
      dimension,
      left,
      right,
      score,
      leans:
        score === null || Math.abs(score) <= 0.171
          ? undefined
          : score > 0
            ? right
            : left,
    };
  });
  return {
    source: EVIDENCE_SOURCE,
    scales,
    gaps,
    extended,
    coverage: plain.filter((p) => original[p]).length / plain.length,
    note: gaps.length
      ? `No whole-word research projection: ${gaps.join(", ")} is outside the category model.`
      : extended.length
        ? `Class extrapolation for ${extended.join(", ")}; not a directly studied phoneme set.`
        : "Within the source phoneme inventory. Averaging is still an unvalidated extension to this word.",
  };
}
