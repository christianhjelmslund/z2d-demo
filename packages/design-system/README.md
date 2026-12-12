# @z2d/design-system

Tokens for every Bolo surface. The brief: **calm, precise, premium**: the Apple of
user research. Generous whitespace, the system font stack, quiet neutrals with one
indigo accent, soft radii, subtle depth, crisp motion.

- `tokens.ts` is the source of truth (plain TS, no build needed to import it).
- `tokens.css` is generated from it: `pnpm --filter @z2d/design-system build`.
  `pnpm --filter @z2d/design-system check` fails if it is stale.

Every custom property is prefixed `--z2d-` so it never collides with a host page.

## Use it

Company-facing apps (landing, dashboard):

```css
@import "@z2d/design-system/tokens.css";

.card {
  padding: var(--z2d-space-6);
  border-radius: var(--z2d-radius-xl);
  background: var(--z2d-color-surface);
  box-shadow: var(--z2d-shadow-ring), var(--z2d-shadow-md);
  transition: transform var(--z2d-duration-base) var(--z2d-ease-out);
}
```

Dark sections: put `data-theme="dark"` on any element; the semantic `--z2d-color-*`
roles flip, the raw scales stay.

The widget (shadow DOM, can't see the page's stylesheets) inlines the tokens:

```ts
import { widgetCss } from "@z2d/design-system";

shadow.innerHTML = `<style>${widgetCss(":host", color)} …</style>…`;
// later, to re-theme live:
host.style.setProperty("--z2d-accent", newColor);
host.style.setProperty("--z2d-w-on-accent", onAccent(newColor));
```

## Layers

| Layer | Vars | Use for |
|---|---|---|
| Core scales | `--z2d-neutral-{0…950}`, `--z2d-accent-{50…900}`, `--z2d-text-*`, `--z2d-space-*`, `--z2d-radius-*`, `--z2d-shadow-*`, `--z2d-duration-*`, `--z2d-ease-*` | building blocks; prefer roles in UI code |
| Semantic roles | `--z2d-color-{bg, bg-subtle, surface, surface-raised, surface-sunken, border, border-strong, text, text-secondary, text-tertiary, accent, accent-hover, accent-soft, accent-text, on-accent, focus-ring, success, warning, danger…}` | all company-facing UI; light + dark |
| Widget layer | `--z2d-accent` + `--z2d-w-*` | the end-user widget: rounder, floatier, a soft overshoot on entrances |

### `--z2d-accent`: the customer's brand colour

The widget is themed by exactly one variable. Everything else in the widget layer
(`--z2d-w-accent-hover`, `-soft`, `-glow`, `-shadow-accent`, `-gradient`) is derived
from it with `color-mix()`. Custom properties resolve where they are declared, so
override `--z2d-accent` **on the same element that declares the widget layer**
(`:host` in the widget) or re-declare the layer with `widgetCss(selector, color)`.
Use `onAccent(color)` to pick white or near-black text for a light brand colour.

## Scales at a glance

- **Type**: system stack (`-apple-system`, SF Pro, Inter, Segoe UI…), no web font.
  `xs 12 · sm 14 · base 16 · lg 18 · xl 20 · 2xl 24 · 3xl 30 · 4xl 36 · 5xl 48 · 6xl 60 · 7xl 72 · 8xl 96`,
  each with matching `--z2d-leading-*` and a tightening `--z2d-tracking-*`.
  Weights 400/500/600/700. Eyebrow labels: `--z2d-tracking-caps`.
- **Space**: Tailwind's 4px scale, `--z2d-space-{0, px, 0-5, 1, 1-5, 2 … 48}` (`space-4` = 16px).
- **Radius**: `xs 4 · sm 6 · md 10 · lg 14 · xl 20 · 2xl 28 · 3xl 36 · full`.
- **Shadow**: layered contact + ambient, `xs → xl`, plus `ring` (hairline edge) and `focus`.
- **Motion**: `instant 80 · fast 140 · base 220 · slow 360 · slower 560` ms;
  eases `standard`, `out` (entrances), `in` (exits), `in-out`. Durations drop to
  0 under `prefers-reduced-motion`.
- **Layout**: `--z2d-container` 72rem, `--z2d-container-wide` 80rem, `--z2d-prose` 40rem.

## Rules

- No magic pixel values in product CSS: reach for a token. If one is missing, add it here.
- One accent per surface. Status colours are for status, never decoration.
- Depth comes from `--z2d-shadow-ring` + one soft shadow, not borders stacked on borders.
- Motion is short and purposeful; the widget may overshoot (`--z2d-w-ease-pop`), company UI never does.
