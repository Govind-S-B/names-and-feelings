import { AXES, impression, type Impression } from "./feelings";
import { validatePhones } from "./pronunciation";

export const TASTE_VERSION = "taste-1";
export interface Feedback {
  name: string;
  phones: string[];
  features: number[];
  vote: 1 | -1;
  at: number;
  version: string;
}
export type FeedbackMap = Record<string, Feedback>;
export function tasteKey(name: string, phones: string[]) {
  return `${name.trim().toLowerCase()}|${phones.join(" ")}`;
}
// A small interpretable seed: sound, length, shape and spelling. No unread item is a negative.
export function tasteFeatures(profile: Impression): number[] {
  const word = profile.word.toLowerCase(),
    vector = AXES.map((a) => (profile.axes[a] - 0.5) * 2);
  vector.push(
    Math.max(-1, Math.min(1, (word.length - 7) / 7)),
    /[aeiouy]$/.test(word) ? 0.5 : -0.5,
    Math.max(
      -1,
      Math.min(
        1,
        (profile.phones.filter((p) => /[AEIOU]/.test(p[0])).length - 2) / 4,
      ),
    ),
  );
  const grams = new Array(32).fill(0),
    padded = `^${word}$`;
  for (let i = 0; i < padded.length - 1; i++) {
    const hash = (padded.charCodeAt(i) * 31 + padded.charCodeAt(i + 1)) >>> 0;
    grams[hash % 32] +=
      ((hash >>> 5) % 2 ? 1 : -1) / Math.sqrt(padded.length - 1);
  }
  return [...vector, ...grams.map((v) => v * 0.55)];
}
export function feedbackFor(
  profile: Impression,
  vote: 1 | -1,
  at = Date.now(),
): Feedback {
  return {
    name: profile.word,
    phones: [...profile.phones],
    features: tasteFeatures(profile),
    vote,
    at,
    version: TASTE_VERSION,
  };
}
export function validFeedback(value: unknown): value is FeedbackMap {
  const validReading = (phones: unknown) => {
    try {
      if (!Array.isArray(phones)) return false;
      validatePhones(phones);
      return true;
    } catch {
      return false;
    }
  };
  return (
    !!value &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    Object.keys(value).length <= 10000 &&
    Object.entries(value).every(
      ([key, f]) =>
        f &&
        typeof f.name === "string" &&
        !!f.name.trim() &&
        !/[\p{C}\p{Zl}\p{Zp}]/u.test(f.name) &&
        f.name.length <= 80 &&
        Array.isArray(f.phones) &&
        f.phones.length <= 80 &&
        f.phones.every(
          (p: unknown) => typeof p === "string" && /^[A-Z]{1,3}[012]?$/.test(p),
        ) &&
        validReading(f.phones) &&
        key === tasteKey(f.name, f.phones) &&
        f.version === TASTE_VERSION &&
        (f.vote === 1 || f.vote === -1) &&
        Number.isFinite(f.at) &&
        Array.isArray(f.features) &&
        f.features.length === 41 &&
        f.features.every(
          (x: unknown) =>
            typeof x === "number" && Number.isFinite(x) && Math.abs(x) <= 5,
        ),
    )
  );
}
// Re-read older votes after sound-model changes; the vote and saved identity stay intact.
const currentFeedback = new WeakMap<Feedback, Feedback>();
function currentFeatures(row: Feedback) {
  let value = currentFeedback.get(row);
  if (!value) {
    value = { ...row, features: tasteFeatures(impression(row.name, {
      phones: row.phones, source: "Saved pronunciation",
    })) };
    currentFeedback.set(row, value);
  }
  return value;
}
export function learnTaste(feedback: FeedbackMap) {
  const rows = Object.values(feedback).map(currentFeatures),
    positives = rows.filter((f) => f.vote === 1),
    negatives = rows.filter((f) => f.vote === -1);
  const centroid = (samples: Feedback[]) =>
    Array.from(
      { length: 41 },
      (_, i) =>
        samples.reduce((s, f) => s + f.features[i], 0) /
        Math.max(1, samples.length),
    );
  const liked = centroid(positives),
    disliked = centroid(negatives);
  const similarity = (a: number[], b: number[]) =>
    Math.exp(-a.reduce((s, x, i) => s + (x - b[i]) ** 2, 0) / 2);
  return {
    count: rows.length,
    likes: positives.length,
    dislikes: negatives.length,
    score(profile: Impression) {
      const known = feedback[tasteKey(profile.word, profile.phones)];
      if (known) return known.vote;
      const features = tasteFeatures(profile);
      return (
        (positives.length ? similarity(features, liked) : 0) -
        (negatives.length ? similarity(features, disliked) : 0)
      );
    },
    reason(profile: Impression) {
      if (!rows.length) return "Like a few names to start learning your taste.";
      const features = tasteFeatures(profile);
      let nearest = rows[0],
        best = -Infinity;
      for (const row of rows) {
        const fit = similarity(features, row.features);
        if (fit > best) {
          best = fit;
          nearest = row;
        }
      }
      return `Shares sound or spelling features with ${nearest.name}, which you ${nearest.vote === 1 ? "liked" : "passed on"}.`;
    },
  };
}
export function rankByTaste<T>(
  items: T[],
  profile: (item: T) => Impression | undefined,
  feedback: FeedbackMap,
): T[] {
  const model = learnTaste(feedback);
  if (!model.count) return [...items];
  return items
    .map((item, index) => {
      const p = profile(item);
      return { item, index, score: p ? model.score(p) : -2 };
    })
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .map((x) => x.item);
}
