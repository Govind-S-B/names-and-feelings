import constants from "./constants.json";
export const MOODS = constants.moods;
export type Mood = keyof typeof MOODS;
export type MoodMix = Partial<Record<Mood, number>>;
export const MOOD_NAMES = Object.keys(MOODS) as Mood[];
/** Canonical order makes a mix independent of JSON key insertion order. */
export function moodWeights(value: unknown): [Mood, number][] {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
    Object.entries(value).some(([key, weight]) => !Object.hasOwn(MOODS, key) ||
      typeof weight !== 'number' || !Number.isFinite(weight) || weight < 0 || weight > 1))
    throw new Error('Choose known moods with weights from 0 to 1.');
  const mix = value as MoodMix;
  const entries = MOOD_NAMES.map(m => [m, mix[m] ?? 0] as [Mood, number]).filter(([, n]) => n > 0);
  const total = entries.reduce((sum, [, n]) => sum + n, 0);
  if (!total) throw new Error('Choose at least one mood with a positive weight.');
  return entries.map(([m, n]) => [m, n / total]);
}
export function strongestMoods(mix: MoodMix): [Mood, number][] {
  return moodWeights(mix).sort((a, b) => b[1] - a[1]);
}
/** Moods shown in the first row of the picker; the rest sit under "More moods". */
export const FRONT: readonly string[] = constants.front;
/** One plain line per mood: how its names are meant to feel. */
export const FEEL = constants.feel as Record<string, string>;
/** Display names for the three dials (the setting keys stay energy/weight/novelty). */
export const DIAL_LABELS = {
  energy: "Sharpness",
  weight: "Weight",
  novelty: "Novelty",
} as const;
export const DIALS = ["energy", "weight", "novelty"] as const;
export type Dial = (typeof DIALS)[number];
export type Opening = "any" | "vowel" | "consonant" | "cluster";
export type Ending = "open" | "closed" | "either";
export interface Profile {
  energy: number;
  weight: number;
  novelty: number;
  ending: Ending;
}
export interface Settings {
  moodMix?: MoodMix;
  mood?: string;
  length?: number;
  seed?: string | number;
  energy?: number;
  weight?: number;
  novelty?: number;
  syllables?: number | null;
  ending?: Ending;
  opening?: Opening;
}
/** Single-mood shorthand is accepted only at the settings boundary. */
export function moodMixOf(settings: Settings = {}): MoodMix {
  for (const key of ['blend', 'feelingTarget'])
    if (Object.hasOwn(settings, key)) throw new Error(`${key} is no longer supported. Use moodMix.`);
  if (settings.mood !== undefined && settings.moodMix !== undefined)
    throw new Error('Use either mood or moodMix, not both.');
  if (settings.mood !== undefined && (typeof settings.mood !== 'string' || !Object.hasOwn(MOODS, settings.mood)))
    throw new Error(`unknown mood: ${settings.mood}`);
  const mix = settings.moodMix !== undefined ? settings.moodMix : {[settings.mood ?? 'calm']: 1};
  moodWeights(mix);
  return mix;
}
export function resolveProfile(settings: Settings = {}): Profile {
  const weights = moodWeights(moodMixOf(settings));
  const endings = new Set(weights.map(([m]) => MOODS[m].ending));
  const result: Profile = {
    energy: 0,
    weight: 0,
    novelty: 0,
    ending: endings.size === 1 ? MOODS[weights[0][0]].ending as Ending : 'either',
  };
  for (const dial of DIALS)
    result[dial] = weights.reduce((sum, [m, share]) => sum + MOODS[m][dial] * share, 0);
  const { ending } = settings;
  for (const dial of DIALS) {
    const v = settings[dial];
    if (v !== undefined) {
      if (!Number.isFinite(v) || v < 0 || v > 10)
        throw new Error(`${dial} must be between 0 and 10`);
      result[dial] = v;
    }
    result[dial] = Number(result[dial].toFixed(8));
  }
  if (ending !== undefined) {
    if (!["open", "closed", "either"].includes(ending))
      throw new Error("ending must be open, closed, or either");
    result.ending = ending;
  }
  return result;
}
