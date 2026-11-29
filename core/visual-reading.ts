// Retained for offline compatibility with previously saved/imported reviews.
import fonts from "./font-library.json";
import palettes from "./palette-library.json";
import { validatePhones } from "./pronunciation";

export interface VisualReading {
  version: 1;
  word: string;
  phones: string[];
  qualities: string[];
  summary: string;
  caveat: string;
  fonts: string[];
  palettes: string[];
  model: string;
  readAt: number;
}
const text = (v: unknown, max: number) => typeof v === "string" && v.length > 0 && v.length <= max && !/[\p{C}\p{Zl}\p{Zp}]/u.test(v);
const list = (v: unknown, max: number, valid: (s: unknown) => boolean) => Array.isArray(v) && v.length >= 1 && v.length <= max && v.every(valid) && new Set(v).size === v.length;
export function validVisualReading(value: unknown): value is VisualReading {
  const r = value as VisualReading;
  try {
    if (!r || r.version !== 1 || !text(r.word,80) || !text(r.summary,600) || !text(r.caveat,400) ||
      !text(r.model,80) || !Number.isFinite(r.readAt) ||
      !list(r.qualities,4,x => text(x,40)) ||
      !list(r.fonts,4,x => fonts.some(f => f.id === x)) ||
      !list(r.palettes,4,x => palettes.some(p => p.name === x))) return false;
    validatePhones(r.phones);
    return true;
  } catch { return false; }
}
