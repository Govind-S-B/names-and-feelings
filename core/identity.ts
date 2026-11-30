import { validConfig, type SearchConfig } from "./workbench";
import {
  FEELINGS,
  strongest,
  impression,
  validateMix,
  type FeelingMix,
  type Impression,
} from "./feelings";
import { wordDesign, typeFit, type TypeTraits, type WordDesign } from "./word-design";
import { visualFit } from "./visual-fit";
import { climateTreatment, wordmarkFor, type Wordmark } from "./climate-treatment";
import fontLibrary from "./font-library.json";
import { paletteChecks, paletteRecommendations, paletteFromLibrary, type Palette } from "./palette";
import { validatePhones } from "./pronunciation";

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
  origin?: { title: string; config: SearchConfig };
  brief: FeelingMix;
  wordmark: Wordmark;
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
  return `${identity.name.toLowerCase()}|${identity.phones.join(" ")}|${identity.fontId}|${["canvas", "ink", "accent", "accentText", "onAccent", "support", "onSupport"].map((k) => identity.palette[k as keyof Palette]).join("")}|${identity.wordmark.casing},${identity.wordmark.size},${identity.wordmark.tracking}`;
}
export function identityFor(p: Impression, variant = 0, feelings: FeelingMix = p.feelings, fontId?: string, brief?: FeelingMix): Identity {
  validateMix(feelings);
  if (!Number.isSafeInteger(variant) || variant < 0) throw new Error("Invalid palette variation.");
  const treatment = climateTreatment(p, brief ?? Object.fromEntries(strongest(feelings, 2)), variant, fontId);
  const value = { version: 1 as const, name: p.word, phones: [...p.phones],
    readingSource: p.source, feelings: {...feelings}, ...treatment, variant };
  return {...value, id:identityId(value), createdAt:Date.now()};
}
export function readIdentity(value: unknown): Identity {
  if (!validIdentity(value)) throw new Error("Invalid identity.");
  return structuredClone(value);
}
export function cycleIdentity(identity: Identity, part: "font" | "palette"): Identity {
  const next = structuredClone(identity);
  const p = impression(identity.name, { phones: identity.phones, source: identity.readingSource });
  const design = wordDesign(p, identity.feelings);
  if (part === "font") {
    const fonts = fontRecommendations(identity.feelings, p);
    const index = fonts.findIndex((f) => f.id === identity.fontId);
    next.fontId = fonts[(index + 1) % fonts.length].id;
  } else {
    const palettes = paletteRecommendations(identity.feelings, design);
    const index = palettes.findIndex((p) =>
      p.colors[0] === identity.palette.canvas &&
      p.colors[1] === identity.palette.accent &&
      p.colors[2] === identity.palette.support,
    );
    next.variant = (index + 1) % palettes.length;
    next.palette = paletteFromLibrary(palettes[next.variant], identity.feelings, next.variant);
  }
  next.wordmark = wordmarkFor(p, next.fontId, next.brief);
  next.id = identityId(next);
  next.createdAt = Date.now();
  return next;
}
export function validIdentity(value: unknown): value is Identity {
  try {
    const i = value as Identity;
    if (
      !i ||
      typeof i !== "object" ||
      Array.isArray(i) ||
      Object.keys(i).some(k => !["id", "version", "origin", "brief", "wordmark", "name", "phones", "readingSource", "feelings", "palette", "fontId", "variant", "createdAt"].includes(k)) ||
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
    if(i.origin !== undefined) {
      if(!i.origin || typeof i.origin.title!=='string' || i.origin.title.length>120) return false;
      if(!validConfig(i.origin.config)) return false;
    }
    validatePhones(i.phones);
    validateMix(i.feelings);
    validateMix(i.brief);
    {
      const w = i.wordmark;
      if (!w || Object.keys(w).some(k=>!["casing","size","tracking"].includes(k)) || !["natural", "upper"].includes(w.casing) ||
        !Number.isFinite(w.size) || w.size < 1 || w.size > 30 ||
        !Number.isFinite(w.tracking) || w.tracking < -.06 || w.tracking > .08) return false;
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
