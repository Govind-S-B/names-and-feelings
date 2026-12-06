import constants from "./constants.json";
import { UNITS, type Unit } from "./grammar";
export { MOODS, DIALS, resolveProfile } from "./profile";
export type { Dial, Opening, Ending, Profile, Settings } from "./profile";
export type Inventory = [string, string[]][];
export const ONSETS: Inventory = UNITS.o.map((u) => [u.text, u.sounds]);
export const MIDDLES: Inventory = UNITS.m.map((u) => [u.text, u.sounds]);
export const CODAS: Inventory = UNITS.c.map((u) => [u.text, u.sounds]);
export const CONSONANT_PHONES = constants.consonant_phones as Record<
  string,
  string
>;
export const VOWEL_PHONES = constants.vowel_phones as Record<string, string>;
export const unitPhones = (u: Unit): string[] =>
  u.sounds.map((s) => (u.vowel ? VOWEL_PHONES[s] : CONSONANT_PHONES[s]));
export const capitalize = (s: string) => s[0].toUpperCase() + s.slice(1);
export function sum(values: number[]): number {
  let total = 0,
    correction = 0;
  for (const value of values) {
    const next = total + value;
    correction +=
      Math.abs(total) >= Math.abs(value)
        ? total - next + value
        : value - next + total;
    total = next;
  }
  return total + correction;
}
