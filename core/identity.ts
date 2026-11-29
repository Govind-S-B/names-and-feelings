import {
  FEELINGS,
  strongest,
  impression,
  validateMix,
  type FeelingMix,
  type Impression,
} from "./feelings";
import { wordDesign, typeFit, DESIGN_VERSION, type TypeTraits, type WordDesign } from "./word-design";
import { visualFit } from "./visual-fit";
import { treatmentFor, treatmentPalette, TREATMENT_VERSION } from "./identity-treatment";
import { climateTreatment, CLIMATE_VERSION, wordmarkFor, type Wordmark } from "./climate-treatment";
import fontLibrary from "./font-library.json";
import { validVisualReading, type VisualReading } from "./visual-reading";
import { paletteFor, paletteChecks, paletteRecommendations, PALETTE_LIBRARY, paletteFromLibrary, type Palette } from "./palette";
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
  visual: TypeTraits;
}
export const FONT_PAIRS: FontPair[] = fontLibrary as FontPair[];
export const fontLabel = (pair: FontPair) =>
  `${pair.display === "Funnel" ? "Funnel Display" : pair.display} + ${pair.body}`;
function fontFit(feelings: FeelingMix, font: FontPair, design?: WordDesign) {
  if (design) return .1 * visualFit(design.paletteFeelings, font.matches) + .9 * typeFit(design.type, font.visual) -
    (font.tags[0] === "Handwritten" && design.type.flourish < .55 ? .06 : 0);
  return visualFit(feelings, font.matches) -
    (font.tags[0] === "Handwritten" && (feelings.playful ?? 0.5) < 0.65 ? 0.06 : 0) -
    (font.tags[0] === "Condensed" && (feelings.bold ?? 0.5) < 0.65 ? 0.06 : 0);
}
export function fontRecommendations(feelings: FeelingMix, p?: Impression): FontPair[] {
  validateMix(feelings);
  const design = p ? wordDesign(p, feelings) : undefined;
  return [...FONT_PAIRS].sort((a, b) => fontFit(feelings, b, design) - fontFit(feelings, a, design));
}
export interface Identity {
  id: string;
  version: 1;
  designVersion?: number;
  reading?: VisualReading;
  brief?: FeelingMix;
  wordmark?: Wordmark;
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
  return `${identity.name.toLowerCase()}|${identity.phones.join(" ")}|${identity.fontId}|${["canvas", "ink", "accent", "accentText", "onAccent", "support", "onSupport"].map((k) => identity.palette[k as keyof Palette]).join("")}${identity.wordmark ? `|${identity.wordmark.casing},${identity.wordmark.layout},${identity.wordmark.size},${identity.wordmark.tracking},${identity.wordmark.accentShare}` : ""}`;
}
export function originalIdentityFor(
  p: Impression,
  variant = 0,
  feelings: FeelingMix = p.feelings,
  fontId?: string,
): Identity {
  const design = wordDesign(p, feelings),
    ranked = fontRecommendations(feelings, p),
    font = fontId
      ? FONT_PAIRS.find((f) => f.id === fontId)
      : ranked[0];
  if (!font) throw new Error("Choose a supported font pairing.");
  const value = {
    version: 1 as const,
    designVersion: DESIGN_VERSION,
    name: p.word,
    phones: [...p.phones],
    readingSource: p.source,
    feelings: { ...feelings },
    palette: paletteFor(feelings, variant, design),
    fontId: font.id,
    variant,
  };
  return { ...value, id: identityId(value), createdAt: Date.now() };
}
export function previousIdentityFor(p: Impression, variant = 0, feelings: FeelingMix = p.feelings, fontId?: string): Identity {
  validateMix(feelings);
  // Deliberate interpretation edits retain the existing detail editor behavior.
  if (Object.entries(feelings).some(([key, value]) => value !== p.feelings[key as keyof FeelingMix]))
    return originalIdentityFor(p, variant, feelings, fontId);
  if (!Number.isSafeInteger(variant) || variant < 0) throw new Error("Invalid palette variation.");
  const example = treatmentFor(p);
  const font = FONT_PAIRS.find(f => f.id === (fontId ?? example.fontId));
  if (!font) throw new Error("Choose a supported font pairing.");
  const palette = variant ? paletteFor(feelings, variant - 1, wordDesign(p, feelings)) :
    treatmentPalette(example, FEELINGS.filter(f => (feelings[f] ?? 0) > .5).slice(0, 3));
  palette.variant = variant;
  const value = { version: 1 as const, designVersion: TREATMENT_VERSION, name: p.word,
    phones: [...p.phones], readingSource: p.source, feelings: { ...feelings },
    palette, fontId: font.id, variant };
  return { ...value, id: identityId(value), createdAt: Date.now() };
}
export function identityFor(p: Impression, variant = 0, feelings: FeelingMix = p.feelings, fontId?: string, brief?: FeelingMix): Identity {
  validateMix(feelings);
  if (!Number.isSafeInteger(variant) || variant < 0) throw new Error("Invalid palette variation.");
  const treatment = climateTreatment(p, brief ?? Object.fromEntries(strongest(feelings, 2)), variant, fontId);
  const value = { version: 1 as const, designVersion: CLIMATE_VERSION, name: p.word, phones: [...p.phones],
    readingSource: p.source, feelings: {...feelings}, ...treatment, variant };
  return {...value, id:identityId(value), createdAt:Date.now()};
}
export function identityWithReading(identity: Identity, reading: VisualReading): Identity {
  if (!validVisualReading(reading) || reading.word !== identity.name || reading.phones.join(" ") !== identity.phones.join(" "))
    throw new Error("The word reading does not match this identity.");
  const next = { ...structuredClone(identity), reading: structuredClone(reading), designVersion: DESIGN_VERSION,
    fontId: reading.fonts[0], variant: 0,
    palette: paletteFromLibrary(PALETTE_LIBRARY.find(p => p.name === reading.palettes[0])!, identity.feelings),
    createdAt: Date.now() };
  if (next.wordmark && next.brief) next.wordmark = wordmarkFor(
    impression(next.name, {phones:next.phones,source:next.readingSource}), next.fontId, next.brief);
  if (next.wordmark) next.designVersion = CLIMATE_VERSION;
  next.id = identityId(next);
  return next;
}
export function cycleIdentity(identity: Identity, part: "font" | "palette"): Identity {
  const next = structuredClone(identity);
  const p = impression(identity.name, { phones: identity.phones, source: identity.readingSource });
  const design = wordDesign(p, identity.feelings);
  if (part === "font") {
    const fonts = identity.reading ? identity.reading.fonts.map(id => FONT_PAIRS.find(f => f.id === id)!) : fontRecommendations(identity.feelings, p);
    const index = fonts.findIndex((f) => f.id === identity.fontId);
    next.fontId = fonts[(index + 1) % fonts.length].id;
  } else {
    const palettes = identity.reading ? identity.reading.palettes.map(name => PALETTE_LIBRARY.find(p => p.name === name)!) : paletteRecommendations(identity.feelings, design);
    const index = palettes.findIndex((p) =>
      p.colors[0] === identity.palette.canvas &&
      p.colors[1] === identity.palette.accent &&
      p.colors[2] === identity.palette.support,
    );
    next.variant = (index + 1) % palettes.length;
    next.palette = paletteFromLibrary(palettes[next.variant], identity.feelings, next.variant);
  }
  if (next.wordmark && next.brief) next.wordmark = wordmarkFor(p, next.fontId, next.brief);
  next.designVersion = next.wordmark ? CLIMATE_VERSION : DESIGN_VERSION;
  next.id = identityId(next);
  next.createdAt = Date.now();
  return next;
}
// The word and its mood brief determine the identity; seed, neighbours and order do not.
export function identityForBoard(p: Impression, _previous: Identity[], brief?: FeelingMix): Identity {
  return identityFor(p, 0, p.feelings, undefined, brief);
}
export function validIdentity(value: unknown): value is Identity {
  try {
    const i = value as Identity;
    if (
      !i ||
      i.version !== 1 ||
      (i.designVersion !== undefined && (!Number.isSafeInteger(i.designVersion) || i.designVersion < 1)) ||
      typeof i.name !== "string" ||
      !i.name.trim() ||
      i.name.length > 80 ||
      /[\p{C}\p{Zl}\p{Zp}]/u.test(i.name) ||
      typeof i.readingSource !== "string" ||
      i.readingSource.length > 160 ||
      !FONT_PAIRS.some((f) => f.id === i.fontId) ||
      !Number.isSafeInteger(i.variant) ||
      i.variant < 0 ||
      !Number.isFinite(i.createdAt) ||
      (i.reading !== undefined && (!validVisualReading(i.reading) || i.reading.word !== i.name || i.reading.phones.join(" ") !== i.phones.join(" ")))
    )
      return false;
    validatePhones(i.phones);
    validateMix(i.feelings);
    if (i.brief !== undefined) validateMix(i.brief);
    if (i.wordmark !== undefined) {
      const w = i.wordmark;
      if (!w || !i.brief || !["natural", "upper"].includes(w.casing) || !["open", "band", "panel"].includes(w.layout) ||
        !Number.isFinite(w.size) || w.size < 1 || w.size > 30 ||
        !Number.isFinite(w.tracking) || w.tracking < -.06 || w.tracking > .08 ||
        !Number.isFinite(w.accentShare) || w.accentShare < .1 || w.accentShare > .5) return false;
    }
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
