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
export function paletteRecommendations(mix: FeelingMix) {
  validateMix(mix);
  const ranked = [...PALETTE_LIBRARY].sort(
    (a, b) => visualFit(mix, b.matches) - visualFit(mix, a.matches),
  );
  const best = visualFit(mix, ranked[0].matches);
  return ranked.filter((p) => visualFit(mix, p.matches) >= best - 0.03);
}
export function paletteFor(mix: FeelingMix, variant = 0): Palette {
  if (!Number.isSafeInteger(variant) || variant < 0)
    throw new Error("Invalid palette variation.");
  const compatible = paletteRecommendations(mix);
  const selected = compatible[variant % compatible.length];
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
