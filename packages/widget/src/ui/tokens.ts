// The one seam between the widget and @z2d/design-system.
//
// Everything the widget styles with is a `--z2d-*` custom property from the
// design system, inlined into the shadow root (host-page CSS can't reach it).
// Widget-only sizes that the design system doesn't own live in WIDGET_VARS
// below, built from design-system values, so no magic numbers are scattered
// through the styles.

import { coreVars, light, widgetVars, toCss, duration, ease, widget } from "../../../design-system/tokens";

/** Host pages often set `html { font-size: 62.5% }`; rem inside a shadow root
 *  still follows the host root. Pin everything to px (1rem = 16px). */
const REM_PX = 16;
const remToPx = (css: string) =>
  css.replace(/(-?\d*\.?\d+)rem\b/g, (_, n: string) => `${+(parseFloat(n) * REM_PX).toFixed(3)}px`);

/** Widget-only scale. Values reference design-system space tokens. */
const WIDGET_VARS: Record<string, string> = {
  "--z2d-w-card-width": "calc(var(--z2d-space-48) * 1.875)", // 360px
  "--z2d-w-inset": "var(--z2d-space-5)", // distance from viewport edges
  "--z2d-w-orb-sm": "var(--z2d-space-12)", // 48px: invite, compact panel
  "--z2d-w-orb-md": "var(--z2d-space-14)", // 56px: bubble, compact panel
  "--z2d-w-orb-lg": "calc(var(--z2d-space-24) + var(--z2d-space-4))", // 112px: session hero
  "--z2d-w-control-h": "var(--z2d-space-10)", // 40px buttons
  "--z2d-w-control-sm": "var(--z2d-space-8)", // 32px icon buttons
  "--z2d-w-handle": "var(--z2d-space-10)", // bottom-sheet grab handle width
  "--z2d-w-hairline": "var(--z2d-space-px)",
};

declare const __Z2D_TOKEN_CSS__: string;

/**
 * Build time only (vite.config.ts): `:host { --z2d-…: … }` with just the
 * variables the given stylesheets use, plus whatever those reference.
 * Keeps the full design-system tables out of the loader bundle.
 */
export function buildTokenCss(stylesheets: string[], exclude: string[] = [], accent: string = widget.accent): string {
  const all: Record<string, string> = { ...coreVars(light), ...widgetVars(accent), ...WIDGET_VARS };
  const collect = (sheets: string[]) => {
    const used = new Set<string>();
    const visit = (css: string) => {
      for (const [, name] of css.matchAll(/var\((--z2d-[\w-]+)/g)) {
        if (used.has(name) || !(name in all)) continue;
        used.add(name);
        visit(all[name]);
      }
    };
    sheets.forEach(visit);
    return used;
  };
  const used = collect(stylesheets);
  const skip = collect(exclude);
  const picked = Object.fromEntries(Object.entries(all).filter(([k]) => used.has(k) && !skip.has(k)));
  return remToPx(toCss(":host", picked)).replace(/\n\s*/g, "").replace(/: /g, ":");
}

declare const __Z2D_TOKEN_CSS_SESSION__: string;

/** Token CSS for the shadow root, precomputed at build time. */
export const tokenCss = (): string => __Z2D_TOKEN_CSS__;
/** The extra tokens only the session panel uses (lazy chunk). */
export const sessionTokenCss = (): string => __Z2D_TOKEN_CSS_SESSION__;

const ms = (v: string) => parseFloat(v);

/** Motion values for Web Animations (JS needs numbers, not var()). */
export const motion = {
  fast: ms(duration.fast),
  base: ms(duration.base),
  slow: ms(duration.slow),
  slower: ms(duration.slower),
  pop: ms(widget["duration-pop"]),
  easeOut: ease.out,
  easeIn: ease.in,
  easeStandard: ease.standard,
  easePop: widget["ease-pop"],
};

export const DEFAULT_ACCENT = widget.accent;
