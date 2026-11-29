import type { WordDesign } from "./word-design";
import { visualFit } from "./visual-fit";
import paletteLibrary from "./palette-library.json";
import {
  strongest,
  validateMix,
  type Feeling,
  type FeelingMix,
} from "./feelings";

export interface Palette {
  canvas: string;
  ink: string;
  accent: string;
  accentText: string;
  onAccent: string;
  support: string;
  onSupport: string;
  feelings: Feeling[];
  note: string;
  variant: number;
}
const rgb = (hex: string) => {
  if (!/^#[0-9a-f]{6}$/i.test(hex))
    throw new Error("Use a six-digit hex color.");
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
};
export function luminance(hex: string) {
  const c = rgb(hex).map((v) =>
    v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4,
  );
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
export function contrast(a: string, b: string) {
  const x = luminance(a),
    y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
const inkOn = (background: string, ink = "#171923") =>
  contrast(ink, background) >= 4.5
    ? ink
    : contrast("#FFFFFF", background) >= 4.5
      ? "#FFFFFF"
      : "#000000";
export const PALETTE_LIBRARY = paletteLibrary;
// OKLab lightness/chroma describe the actual colors, independently of mood tags.
export function colorCharacter(hex: string) {
  const [r,g,b] = rgb(hex).map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4);
  const l = Math.cbrt(.4122214708*r + .5363325363*g + .0514459929*b);
  const m = Math.cbrt(.2119034982*r + .6806995451*g + .1073969566*b);
  const s = Math.cbrt(.0883024619*r + .2817188376*g + .6299787005*b);
  const lightness = .2104542553*l + .793617785*m - .0040720468*s;
  const a = 1.9779984951*l - 2.428592205*m + .4505937099*s;
  const bb = .0259040371*l + .7827717662*m - .808675766*s;
  return { lightness, chroma: Math.min(1, Math.hypot(a,bb) / .25), warmth: Math.max(0, Math.min(1, .5 + bb * 3 + a)) };
}
export function paletteRecommendations(mix: FeelingMix, design?: WordDesign) {
  validateMix(mix);
  const score = (p: (typeof PALETTE_LIBRARY)[number]) => {
    const mood = visualFit(design?.paletteFeelings ?? mix, p.matches);
    if (!design) return mood;
    const canvas = colorCharacter(p.colors[0]), accent = colorCharacter(p.colors[1]);
    const error = 1.8 * (canvas.lightness - design.lightness) ** 2 +
      .8 * (accent.chroma - design.chroma) ** 2 +
      (design.temperature === undefined ? 0 : .7 * (accent.warmth - design.temperature) ** 2);
    return .8 * mood + .2 * (1 - error / 2.6);
  };
  const ranked = [...PALETTE_LIBRARY].sort((a, b) => score(b) - score(a));
  const best = score(ranked[0]);
  return ranked.filter((p, index) => (design && index < 3) || score(p) >= best - .025);
}
export function paletteFor(mix: FeelingMix, variant = 0, design?: WordDesign): Palette {
  if (!Number.isSafeInteger(variant) || variant < 0)
    throw new Error("Invalid palette variation.");
  const compatible = paletteRecommendations(mix, design);
  const selected = compatible[variant % compatible.length];
  return paletteFromLibrary(selected, mix, variant);
}
export function paletteFromLibrary(selected: (typeof PALETTE_LIBRARY)[number], mix: FeelingMix, variant = 0): Palette {
  const [canvas, accent, support, preferredInk] = selected.colors;
  const ink = inkOn(canvas, preferredInk);
  const accentText = contrast(accent, canvas) >= 4.5 ? accent : ink;
  return {
    canvas, ink, accent, accentText,
    onAccent: inkOn(accent, preferredInk), support,
    onSupport: inkOn(support, preferredInk),
    feelings: strongest(mix).map(([f]) => f), variant,
    note: `${selected.name}: ${selected.character}`,
  };
}
export function paletteChecks(p: Palette) {
  return [
    {
      label: "Text on canvas",
      foreground: p.ink,
      background: p.canvas,
      minimum: 4.5,
    },
    {
      label: "Button text",
      foreground: p.onAccent,
      background: p.accent,
      minimum: 4.5,
    },
    {
      label: "Text on support",
      foreground: p.onSupport,
      background: p.support,
      minimum: 4.5,
    },
    {
      label: "Accent text on canvas",
      foreground: p.accentText,
      background: p.canvas,
      minimum: 4.5,
    },
    {
      label: "Button border on canvas",
      foreground: p.accentText,
      background: p.canvas,
      minimum: 3,
    },
  ].map((pair) => ({
    ...pair,
    ratio: contrast(pair.foreground, pair.background),
    pass: contrast(pair.foreground, pair.background) >= pair.minimum,
  }));
}
