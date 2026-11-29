import type { Feeling, FeelingMix } from "./feelings";

// Neutral sound cues should not drown out a word's distinguishing qualities.
// Missing catalogue tags are neutral; an explicit zero in the brief is an avoidance.
export function visualFit(brief: FeelingMix, character: FeelingMix) {
  let error = 0, weight = 0;
  for (const [key, value] of Object.entries(brief)) {
    const importance = 0.15 + 1.7 * Math.abs(value - 0.5);
    error += importance * (value - (character[key as Feeling] ?? 0.5)) ** 2;
    weight += importance;
  }
  return 1 - error / weight;
}
