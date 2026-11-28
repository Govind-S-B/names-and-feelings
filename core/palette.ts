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
const HUES: Record<Feeling, number> = {
  calm: 220,
  airy: 205,
  lyrical: 300,
  playful: 58,
  bold: 28,
  grounded: 75,
  crisp: 250,
  round: 38,
  mystic: 300,
  future: 275,
};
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
function linearRGB(l: number, c: number, h: number) {
  const a = c * Math.cos((h * Math.PI) / 180),
    b = c * Math.sin((h * Math.PI) / 180);
  const L = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3,
    M = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3,
    S = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * L - 3.3077115913 * M + 0.2309699292 * S,
    -1.2684380046 * L + 2.6097574011 * M - 0.3413193965 * S,
    -0.0041960863 * L - 0.7034186147 * M + 1.707614701 * S,
  ];
}
export function oklch(l: number, chroma: number, hue: number) {
  let c = chroma,
    values = linearRGB(l, c, hue);
  // Reduce chroma into sRGB instead of clipping channels and shifting the intended hue.
  while (values.some((v) => v < 0 || v > 1) && c > 0.0001) {
    c *= 0.92;
    values = linearRGB(l, c, hue);
  }
  return (
    "#" +
    values
      .map((v) =>
        Math.round(
          255 *
            Math.max(
              0,
              Math.min(
                1,
                v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055,
              ),
            ),
        )
          .toString(16)
          .padStart(2, "0"),
      )
      .join("")
      .toUpperCase()
  );
}
const inkOn = (background: string, ink = "#171923") =>
  contrast(ink, background) >= 4.5
    ? ink
    : contrast("#FFFFFF", background) >= 4.5
      ? "#FFFFFF"
      : "#000000";
export function paletteFor(mix: FeelingMix, variant = 0): Palette {
  validateMix(mix);
  if (!Number.isSafeInteger(variant) || variant < 0)
    throw new Error("Invalid palette variation.");
  const selected = strongest(mix),
    primary = selected[0][0],
    secondary = selected[1]?.[0] ?? primary;
  const dark = variant % 3 === 2 || (primary === "mystic" && variant % 3 === 0),
    offset = [0, -18, 12, 24, -8][Math.floor(variant / 3) % 5];
  const intensity = selected[0][1],
    hue = HUES[primary] + offset,
    accentHue = HUES[secondary] + offset + (variant % 3 === 1 ? 22 : 0);
  const energetic =
    ((mix.bold ?? 0) +
      (mix.playful ?? 0) +
      (mix.crisp ?? 0) +
      (mix.future ?? 0)) /
    Math.max(
      1,
      Object.values(mix).reduce((a, b) => a + b, 0),
    );
  const canvas = oklch(dark ? 0.23 : 0.96, 0.018 + 0.012 * intensity, hue);
  // The third quality adjusts an accent-relative tint instead of introducing an unrelated hue.
  const thirdDelta = selected[2]
    ? ((HUES[selected[2][0]] - accentHue + 540) % 360) - 180
    : 0;
  const supportHue = accentHue + Math.max(-20, Math.min(20, thirdDelta / 6));
  const support = oklch(
    dark ? 0.47 : 0.88,
    0.025 + 0.025 * intensity,
    supportHue,
  );
  const brightFill = ["playful", "airy"].includes(secondary),
    chroma = 0.1 + 0.1 * energetic + (primary === "mystic" ? 0.03 : 0);
  const accent = oklch(
    dark ? 0.78 : brightFill ? 0.74 : 0.53,
    chroma,
    accentHue,
  );
  let accentText = oklch(dark ? 0.78 : 0.51, chroma, accentHue);
  // Solve using the final quantized hex colors, so displayed ratios match actual output.
  for (let i = 0; contrast(accentText, canvas) < 4.5 && i < 45; i++)
    accentText = oklch(
      dark ? 0.78 + i * 0.004 : 0.51 - i * 0.004,
      chroma,
      accentHue,
    );
  const ink = ["grounded", "round", "bold", "playful"].includes(primary)
    ? "#2A1E18"
    : "#171923";
  return {
    canvas,
    ink: inkOn(canvas, ink),
    accent,
    accentText,
    onAccent: inkOn(accent, ink),
    support,
    onSupport: inkOn(support, ink),
    feelings: selected.map(([f]) => f),
    variant,
    note: `${primary} sets the ${dark ? "deep" : "light"} canvas; ${secondary} shapes the accent. The support is a softer relative of the accent${selected[2] ? `, with a temperature shift toward ${selected[2][0]}` : ""}. These are design interpretations.`,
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
