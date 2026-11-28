import {
  FEELINGS,
  validateMix,
  type FeelingMix,
  type Impression,
} from "./feelings";
import fontLibrary from "./font-library.json";
import { paletteFor, paletteChecks, type Palette } from "./palette";
import { validatePhones } from "./pronunciation";
import { feedbackFor, learnTaste, tasteKey, type FeedbackMap } from "./taste";

export interface FontPair {
  id: string;
  display: string;
  body: string;
  weight: number;
  character: string;
  tags: string[];
  matches: FeelingMix;
}
export const FONT_PAIRS: FontPair[] = fontLibrary as FontPair[];
export const fontLabel = (pair: FontPair) =>
  `${pair.display === "Funnel" ? "Funnel Display" : pair.display} + ${pair.body}`;
export function fontRecommendations(feelings: FeelingMix): FontPair[] {
  validateMix(feelings);
  const score = (p: FontPair) =>
    -Object.entries(feelings).reduce(
      (s, [f, v]) => s + (v - (p.matches[f as keyof FeelingMix] ?? 0.1)) ** 2,
      0,
    );
  return [...FONT_PAIRS].sort((a, b) => score(b) - score(a));
}
export interface Identity {
  id: string;
  version: 1;
  name: string;
  phones: string[];
  readingSource: string;
  feelings: FeelingMix;
  palette: Palette;
  fontId: string;
  variant: number;
  createdAt: number;
}
export function identityId(identity: Omit<Identity, "id" | "createdAt">) {
  return `${identity.name.toLowerCase()}|${identity.phones.join(" ")}|${identity.fontId}|${["canvas", "ink", "accent", "accentText", "onAccent", "support", "onSupport"].map((k) => identity.palette[k as keyof Palette]).join("")}`;
}
export function identityFor(
  p: Impression,
  variant = 0,
  feelings: FeelingMix = p.feelings,
  fontId?: string,
): Identity {
  const ranked = fontRecommendations(feelings),
    font = fontId
      ? FONT_PAIRS.find((f) => f.id === fontId)
      : ranked[Math.floor(variant / 3) % Math.min(12, ranked.length)];
  if (!font) throw new Error("Choose a supported font pairing.");
  const value = {
    version: 1 as const,
    name: p.word,
    phones: [...p.phones],
    readingSource: p.source,
    feelings: { ...feelings },
    palette: paletteFor(feelings, variant),
    fontId: font.id,
    variant,
  };
  return { ...value, id: identityId(value), createdAt: Date.now() };
}
export function identityVariant(name: string) {
  let hash = 0;
  for (const c of name.toLowerCase())
    hash = (Math.imul(hash, 31) + c.charCodeAt(0)) >>> 0;
  return hash % 36;
}
export function validIdentity(value: unknown): value is Identity {
  try {
    const i = value as Identity;
    if (
      !i ||
      i.version !== 1 ||
      typeof i.name !== "string" ||
      !i.name.trim() ||
      i.name.length > 80 ||
      /[\p{C}\p{Zl}\p{Zp}]/u.test(i.name) ||
      typeof i.readingSource !== "string" ||
      i.readingSource.length > 160 ||
      !FONT_PAIRS.some((f) => f.id === i.fontId) ||
      !Number.isSafeInteger(i.variant) ||
      i.variant < 0 ||
      !Number.isFinite(i.createdAt)
    )
      return false;
    validatePhones(i.phones);
    validateMix(i.feelings);
    if (
      !i.palette ||
      i.palette.variant !== i.variant ||
      typeof i.palette.note !== "string" ||
      i.palette.note.length > 600 ||
      !Array.isArray(i.palette.feelings) ||
      i.palette.feelings.length > 10 ||
      i.palette.feelings.some((f) => !FEELINGS.includes(f))
    )
      return false;
    if (!paletteChecks(i.palette).every((c) => c.pass)) return false;
    return i.id === identityId(i);
  } catch {
    return false;
  }
}
export function identityFeedback(
  saved: Identity[],
  explicit: FeedbackMap,
  profile: (i: Identity) => Impression,
): FeedbackMap {
  const result: FeedbackMap = {};
  for (const i of saved) {
    const p = profile(i);
    result[tasteKey(i.name, i.phones)] = feedbackFor(p, 1, i.createdAt);
  }
  return { ...result, ...explicit };
}
function colorFeatures(p: Palette) {
  return [p.canvas, p.accent, p.support].flatMap((hex) =>
    [1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16) / 255),
  );
}
// Names remain primary. Saved complete identities also supply a small color/type preference.
export function identityTaste(saved: Identity[], feedback: FeedbackMap) {
  const names = learnTaste(feedback),
    mean = Array.from(
      { length: 9 },
      (_, n) =>
        saved.reduce((s, i) => s + colorFeatures(i.palette)[n], 0) /
        Math.max(1, saved.length),
    );
  const ids = new Set(saved.map((i) => i.id)),
    fonts = new Map<string, number>();
  for (const i of saved) fonts.set(i.fontId, (fonts.get(i.fontId) ?? 0) + 1);
  return {
    score(identity: Identity, p: Impression) {
      const vote = feedback[tasteKey(p.word, p.phones)]?.vote;
      if (vote === -1) return -2;
      if (ids.has(identity.id)) return 3;
      if (vote === 1) return 2;
      const colors = colorFeatures(identity.palette),
        color = Math.exp(
          -colors.reduce((s, v, n) => s + (v - mean[n]) ** 2, 0) / 2,
        );
      const font =
        (fonts.get(identity.fontId) ?? 0) / Math.max(1, saved.length);
      return (
        0.75 * names.score(p) + (saved.length ? 0.17 * color + 0.08 * font : 0)
      );
    },
    count: names.count,
  };
}
