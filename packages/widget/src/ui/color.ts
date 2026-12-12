// Brand colour → readable theme. Accepts any CSS colour (hex, rgb(), hsl(),
// oklch(), named…), normalises it to hex via a 1px canvas, then derives the
// pieces CSS can't (contrast-dependent choices). Tints themselves are derived
// in CSS with color-mix() from --z2d-accent, so a re-theme is one variable.

import { luminance, onAccent } from "../../../design-system/tokens";

type RGB = [number, number, number];

let ctx: CanvasRenderingContext2D | null | undefined;

export function toHex(input: string): string | null {
  try {
    if (ctx === undefined) {
      const c = document.createElement("canvas");
      c.width = c.height = 1;
      ctx = c.getContext("2d", { willReadFrequently: true });
    }
    if (!ctx || typeof input !== "string" || !input.trim()) return null;
    // An invalid colour leaves fillStyle unchanged: detect with two sentinels.
    ctx.fillStyle = "#010203";
    ctx.fillStyle = input;
    const a = ctx.fillStyle;
    ctx.fillStyle = "#030201";
    ctx.fillStyle = input;
    if (a === "#010203" && ctx.fillStyle === "#030201") return null;
    ctx.clearRect(0, 0, 1, 1);
    ctx.fillStyle = "#fff"; // translucent colours: composite over white
    ctx.fillRect(0, 0, 1, 1);
    ctx.fillStyle = input;
    ctx.fillRect(0, 0, 1, 1);
    const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
    return "#" + [r, g, b].map((n) => n.toString(16).padStart(2, "0")).join("");
  } catch {
    return null;
  }
}

const rgbOf = (hex: string): RGB => {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const hexOf = (c: RGB) => "#" + c.map((n) => Math.round(n).toString(16).padStart(2, "0")).join("");
const contrast = (a: RGB, b: RGB) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

/** The accent, darkened just enough to read as text on white (WCAG AA 4.5:1). */
function accentText(hex: string): string {
  let c = rgbOf(hex);
  const white: RGB = [255, 255, 255];
  for (let i = 0; i < 24 && contrast(c, white) < 4.5; i++) c = c.map((v) => v * 0.92) as RGB;
  return hexOf(c);
}

export interface Theme {
  accent: string;
  onAccent: string;
  accentText: string;
}

export function deriveTheme(input: string): Theme | null {
  const hex = toHex(input);
  if (!hex) return null;
  return { accent: hex, onAccent: onAccent(hex), accentText: accentText(hex) };
}
