// Bolo design tokens: the single source of truth.
//
// tokens.css is generated from this file (`pnpm --filter @z2d/design-system build`).
// Every CSS custom property is prefixed `--z2d-` so nothing clashes with a host page.
//
// Layers:
//   1. Core scales      raw values (neutral, accent, type, space, radius, shadow, motion)
//   2. Semantic roles   what UI code should use (bg, surface, text, border, accent…), light + dark
//   3. Widget layer     the end-user widget: same foundation, a little more whimsy,
//                       plus `--z2d-accent`, the per-customer brand colour.

// ---------------------------------------------------------------------------
// 1. Core scales
// ---------------------------------------------------------------------------

/** Slightly cool neutrals. Calm, never pure grey-blue. */
export const neutral = {
  0: "#ffffff",
  25: "#fcfcfd",
  50: "#f7f7f8",
  100: "#f0f0f2",
  200: "#e4e4e8",
  300: "#d1d1d7",
  400: "#a1a1a9",
  500: "#76767f",
  600: "#56565e",
  700: "#3f3f46",
  800: "#26262b",
  900: "#18181b",
  950: "#0b0b0d",
} as const;

/** The one accent: Bolo indigo. */
export const accent = {
  50: "#f3f3ff",
  100: "#e7e7ff",
  200: "#cfcffe",
  300: "#acabfb",
  400: "#8886f6",
  500: "#5e5ce6",
  600: "#4c49d4",
  700: "#3d3ab2",
  800: "#302e8c",
  900: "#23226a",
} as const;

/** Status colours. Used sparingly: outcomes, validation, alerts. */
export const status = {
  success: "#1a9a55",
  successSoft: "#e7f6ed",
  warning: "#b86e00",
  warningSoft: "#fff4dd",
  danger: "#d92d20",
  dangerSoft: "#fdecea",
} as const;

export const font = {
  sans: '-apple-system, BlinkMacSystemFont, "SF Pro Text", "Inter", "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
  display:
    '-apple-system, BlinkMacSystemFont, "SF Pro Display", "Inter", "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
  mono: 'ui-monospace, "SF Mono", SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace',
} as const;

/** Type scale: [font-size, line-height, letter-spacing]. */
export const text = {
  xs: ["0.75rem", "1rem", "0.01em"], //       12
  sm: ["0.875rem", "1.25rem", "0"], //        14
  base: ["1rem", "1.5rem", "-0.006em"], //    16
  lg: ["1.125rem", "1.75rem", "-0.01em"], //  18
  xl: ["1.25rem", "1.75rem", "-0.012em"], //  20
  "2xl": ["1.5rem", "2rem", "-0.016em"], //   24
  "3xl": ["1.875rem", "2.25rem", "-0.02em"], // 30
  "4xl": ["2.25rem", "2.5rem", "-0.024em"], // 36
  "5xl": ["3rem", "3.25rem", "-0.028em"], //  48
  "6xl": ["3.75rem", "4rem", "-0.032em"], //  60
  "7xl": ["4.5rem", "4.75rem", "-0.036em"], // 72
  "8xl": ["6rem", "6rem", "-0.04em"], //      96
} as const;

export const weight = { regular: "400", medium: "500", semibold: "600", bold: "700" } as const;

/** Letter-spacing for small caps labels ("eyebrows"). */
export const tracking = { caps: "0.08em" } as const;

/** Tailwind spacing scale: key × 4px. Keys with a dot become a dash in CSS (`0.5` → `--z2d-space-0-5`). */
export const space = {
  0: "0",
  px: "1px",
  0.5: "0.125rem",
  1: "0.25rem",
  1.5: "0.375rem",
  2: "0.5rem",
  2.5: "0.625rem",
  3: "0.75rem",
  3.5: "0.875rem",
  4: "1rem",
  5: "1.25rem",
  6: "1.5rem",
  7: "1.75rem",
  8: "2rem",
  9: "2.25rem",
  10: "2.5rem",
  11: "2.75rem",
  12: "3rem",
  14: "3.5rem",
  16: "4rem",
  20: "5rem",
  24: "6rem",
  32: "8rem",
  40: "10rem",
  48: "12rem",
} as const;

export const radius = {
  none: "0",
  xs: "0.25rem", //  4
  sm: "0.375rem", // 6
  md: "0.625rem", // 10
  lg: "0.875rem", // 14
  xl: "1.25rem", //  20
  "2xl": "1.75rem", // 28
  "3xl": "2.25rem", // 36
  full: "9999px",
} as const;

/** Soft, layered shadows: a tight contact shadow plus a wide ambient one. */
export const shadow = {
  xs: "0 1px 2px rgb(16 16 24 / 0.05)",
  sm: "0 1px 2px rgb(16 16 24 / 0.04), 0 2px 6px rgb(16 16 24 / 0.04)",
  md: "0 1px 3px rgb(16 16 24 / 0.04), 0 8px 24px rgb(16 16 24 / 0.06)",
  lg: "0 2px 6px rgb(16 16 24 / 0.04), 0 20px 48px rgb(16 16 24 / 0.08)",
  xl: "0 4px 12px rgb(16 16 24 / 0.05), 0 32px 80px rgb(16 16 24 / 0.12)",
  /** Hairline that reads as an edge on any background. */
  ring: "0 0 0 1px rgb(16 16 24 / 0.06)",
} as const;

export const blur = { sm: "8px", md: "16px", lg: "32px" } as const;

export const duration = {
  instant: "80ms",
  fast: "140ms",
  base: "220ms",
  slow: "360ms",
  slower: "560ms",
} as const;

export const ease = {
  /** Default for most UI state changes. */
  standard: "cubic-bezier(0.2, 0, 0, 1)",
  /** Entrances: quick start, long gentle settle. */
  out: "cubic-bezier(0.16, 1, 0.3, 1)",
  /** Exits. */
  in: "cubic-bezier(0.4, 0, 1, 1)",
  inOut: "cubic-bezier(0.65, 0, 0.35, 1)",
} as const;

export const breakpoint = { sm: "640px", md: "768px", lg: "1024px", xl: "1280px" } as const;

export const layout = {
  container: "72rem", // 1152
  containerWide: "80rem", // 1280
  prose: "40rem", // 640
  gutter: space[6],
} as const;

export const z = { base: "0", raised: "10", sticky: "100", overlay: "1000", widget: "2147483647" } as const;

// ---------------------------------------------------------------------------
// 2. Semantic roles
// ---------------------------------------------------------------------------

type Roles = Record<
  | "bg"
  | "bg-subtle"
  | "surface"
  | "surface-raised"
  | "surface-sunken"
  | "border"
  | "border-strong"
  | "text"
  | "text-secondary"
  | "text-tertiary"
  | "text-inverse"
  | "accent"
  | "accent-hover"
  | "accent-soft"
  | "accent-text"
  | "on-accent"
  | "focus-ring"
  | "success"
  | "success-soft"
  | "warning"
  | "warning-soft"
  | "danger"
  | "danger-soft",
  string
>;

export const light: Roles = {
  bg: neutral[0],
  "bg-subtle": neutral[50],
  surface: neutral[0],
  "surface-raised": neutral[0],
  "surface-sunken": neutral[100],
  border: "rgb(16 16 24 / 0.08)",
  "border-strong": "rgb(16 16 24 / 0.16)",
  text: neutral[900],
  "text-secondary": neutral[600],
  "text-tertiary": neutral[500],
  "text-inverse": neutral[0],
  accent: accent[500],
  "accent-hover": accent[600],
  "accent-soft": accent[50],
  "accent-text": accent[600],
  "on-accent": neutral[0],
  "focus-ring": "rgb(94 92 230 / 0.32)",
  success: status.success,
  "success-soft": status.successSoft,
  warning: status.warning,
  "warning-soft": status.warningSoft,
  danger: status.danger,
  "danger-soft": status.dangerSoft,
};

export const dark: Roles = {
  bg: neutral[950],
  "bg-subtle": "#111114",
  surface: "#141417",
  "surface-raised": "#1c1c20",
  "surface-sunken": "#08080a",
  border: "rgb(255 255 255 / 0.08)",
  "border-strong": "rgb(255 255 255 / 0.16)",
  text: "#f5f5f7",
  "text-secondary": neutral[400],
  "text-tertiary": neutral[500],
  "text-inverse": neutral[900],
  accent: accent[400],
  "accent-hover": accent[300],
  "accent-soft": "rgb(136 134 246 / 0.14)",
  "accent-text": accent[300],
  "on-accent": neutral[0],
  "focus-ring": "rgb(136 134 246 / 0.4)",
  success: "#3ccb7f",
  "success-soft": "rgb(60 203 127 / 0.14)",
  warning: "#f5b544",
  "warning-soft": "rgb(245 181 68 / 0.14)",
  danger: "#ff6b5e",
  "danger-soft": "rgb(255 107 94 / 0.14)",
};

// ---------------------------------------------------------------------------
// 3. Widget layer: the end-user surface, a little more whimsical.
//    Everything derives from `--z2d-accent`, which the customer sets
//    (`data-color` on the script tag, or `z2d("theme", { color })`).
// ---------------------------------------------------------------------------

export const widget = {
  /** Per-customer brand colour. Default: Bolo indigo. */
  accent: accent[500],
  /** Derived in CSS from --z2d-accent so one variable re-themes everything. */
  "accent-hover": "color-mix(in oklab, var(--z2d-accent) 86%, black)",
  "accent-soft": "color-mix(in oklab, var(--z2d-accent) 12%, white)",
  "accent-glow": "color-mix(in oklab, var(--z2d-accent) 40%, transparent)",
  /** Text/icon colour on top of the accent. Set with `onAccent(color)` for light brand colours. */
  "on-accent": neutral[0],
  /** Rounder, friendlier shapes than the company UI. */
  "radius-card": radius["2xl"],
  "radius-control": radius.full,
  /** Floats above any host page. */
  "shadow-float": "0 2px 8px rgb(16 16 24 / 0.08), 0 24px 64px rgb(16 16 24 / 0.18)",
  "shadow-accent": "0 8px 24px color-mix(in oklab, var(--z2d-accent) 36%, transparent)",
  /** Playful motion: a soft overshoot for things that pop in. */
  "ease-pop": "cubic-bezier(0.34, 1.56, 0.64, 1)",
  "ease-spring":
    "linear(0, 0.13 4.6%, 0.48 11.4%, 0.84 19.5%, 1.03 26.6%, 1.1 32.7%, 1.09 39.6%, 1.02 52.1%, 0.99 64.6%, 1)",
  "duration-pop": "420ms",
  /** A gentle gradient used on the orb / avatar. */
  gradient:
    "radial-gradient(120% 120% at 30% 20%, color-mix(in oklab, var(--z2d-accent) 55%, white) 0%, var(--z2d-accent) 55%, color-mix(in oklab, var(--z2d-accent) 70%, black) 100%)",
} as const;

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const key = (k: string | number) => String(k).replace(".", "-");

/** All core + semantic (light) custom properties, as a flat map. */
export function coreVars(roles: Roles = light): Record<string, string> {
  const v: Record<string, string> = {};
  for (const [k, val] of Object.entries(neutral)) v[`--z2d-neutral-${k}`] = val;
  for (const [k, val] of Object.entries(accent)) v[`--z2d-accent-${k}`] = val;
  for (const [k, val] of Object.entries(roles)) v[`--z2d-color-${k}`] = val;
  for (const [k, val] of Object.entries(font)) v[`--z2d-font-${k}`] = val;
  for (const [k, [size, lh, tr]] of Object.entries(text)) {
    v[`--z2d-text-${k}`] = size;
    v[`--z2d-leading-${k}`] = lh;
    v[`--z2d-tracking-${k}`] = tr;
  }
  v["--z2d-tracking-caps"] = tracking.caps;
  for (const [k, val] of Object.entries(weight)) v[`--z2d-weight-${k}`] = val;
  for (const [k, val] of Object.entries(space)) v[`--z2d-space-${key(k)}`] = val;
  for (const [k, val] of Object.entries(radius)) v[`--z2d-radius-${k}`] = val;
  for (const [k, val] of Object.entries(shadow)) v[`--z2d-shadow-${k}`] = val;
  v["--z2d-shadow-focus"] = `0 0 0 4px var(--z2d-color-focus-ring)`;
  for (const [k, val] of Object.entries(blur)) v[`--z2d-blur-${k}`] = val;
  for (const [k, val] of Object.entries(duration)) v[`--z2d-duration-${k}`] = val;
  for (const [k, val] of Object.entries(ease)) v[`--z2d-ease-${key(k).replace(/[A-Z]/g, (c) => "-" + c.toLowerCase())}`] = val;
  for (const [k, val] of Object.entries(layout)) v[`--z2d-${k.replace(/[A-Z]/g, (c) => "-" + c.toLowerCase())}`] = val;
  for (const [k, val] of Object.entries(z)) v[`--z2d-z-${k}`] = val;
  return v;
}

/** Semantic role overrides only (for a dark scope). */
export function roleVars(roles: Roles): Record<string, string> {
  const v: Record<string, string> = {};
  for (const [k, val] of Object.entries(roles)) v[`--z2d-color-${k}`] = val;
  return v;
}

/** Widget layer custom properties. `--z2d-accent` comes first so the rest can derive from it. */
export function widgetVars(color: string = widget.accent): Record<string, string> {
  const v: Record<string, string> = { "--z2d-accent": color };
  for (const [k, val] of Object.entries(widget)) if (k !== "accent") v[`--z2d-w-${k}`] = val;
  v["--z2d-w-on-accent"] = onAccent(color);
  return v;
}

/** Serialise a var map to a CSS rule. */
export function toCss(selector: string, vars: Record<string, string>): string {
  const body = Object.entries(vars)
    .map(([k, val]) => `  ${k}: ${val};`)
    .join("\n");
  return `${selector} {\n${body}\n}\n`;
}

/**
 * Everything the widget needs inside its shadow root, in one string:
 *   shadow.innerHTML = `<style>${widgetCss(":host", color)}…</style>`
 */
export function widgetCss(selector = ":host", color: string = widget.accent): string {
  return toCss(selector, { ...coreVars(light), ...widgetVars(color) });
}

/** Parse #rgb / #rrggbb. Returns null for anything else (named colours, rgb()…). */
export function parseHex(color: string): [number, number, number] | null {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(color.trim());
  if (!m) return null;
  let h = m[1];
  if (h.length === 3) h = h.replace(/./g, (c) => c + c);
  const n = parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** WCAG relative luminance, 0..1. */
export function luminance([r, g, b]: [number, number, number]): number {
  const lin = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

/** Readable foreground (white or near-black) for text on a brand colour. */
export function onAccent(color: string): string {
  const rgb = parseHex(color);
  if (!rgb) return neutral[0];
  // Pick whichever gives the higher contrast ratio.
  const L = luminance(rgb);
  const vsWhite = 1.05 / (L + 0.05);
  const vsDark = (L + 0.05) / (luminance([24, 24, 27]) + 0.05);
  return vsWhite >= vsDark ? neutral[0] : neutral[900];
}

export const tokens = {
  neutral,
  accent,
  status,
  font,
  text,
  weight,
  tracking,
  space,
  radius,
  shadow,
  blur,
  duration,
  ease,
  breakpoint,
  layout,
  z,
  light,
  dark,
  widget,
} as const;

export default tokens;
