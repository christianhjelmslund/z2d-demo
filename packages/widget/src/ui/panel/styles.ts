// Session panel styles. Shipped in the lazy chunk, added to the shadow root on mount.

export const PANEL_CSS = `
.btn-soft { background-color: var(--z2d-color-surface-sunken); }
.btn-soft:hover { background-color: var(--z2d-color-border-strong); }
.between { justify-content: space-between; }
.btn-block { flex: 1; }
.rec { width: var(--z2d-space-1-5); height: var(--z2d-space-1-5); border-radius: 50%; background: var(--z2d-color-danger); animation: z2d-rec 1.6s var(--z2d-ease-in-out) infinite; }
@keyframes z2d-rec { 50% { opacity: 0.35; } }
@media (prefers-reduced-motion: reduce) { .rec { animation: none; } }
/* ---------- profile ---------- */
.field { display: flex; flex-direction: column; gap: var(--z2d-space-2); }
.label { font-size: var(--z2d-text-xs); line-height: var(--z2d-leading-xs); font-weight: var(--z2d-weight-semibold); color: var(--z2d-color-text-secondary); }
.chips { display: flex; flex-wrap: wrap; gap: var(--z2d-space-1-5); }
.chip-sm, .input {
  font: inherit; color: var(--z2d-color-text);
  height: var(--z2d-w-control-sm); border-radius: var(--z2d-radius-full);
  border: 0; background: var(--z2d-color-surface-sunken);
  transition: background-color var(--z2d-duration-fast) var(--z2d-ease-standard), color var(--z2d-duration-fast) var(--z2d-ease-standard);
}
.chip-sm { appearance: none; cursor: pointer; padding: 0 var(--z2d-space-3); font-weight: var(--z2d-weight-medium); font-variant-numeric: tabular-nums; }
.chip-sm:hover { background-color: var(--z2d-w-accent-soft); }
.chip-sm[aria-pressed="true"] { background-color: var(--z2d-accent); color: var(--z2d-w-on-accent); }
.input { width: 100%; height: var(--z2d-w-control-h); padding: 0 var(--z2d-space-4); border-radius: var(--z2d-radius-lg); }
.input::placeholder { color: var(--z2d-color-text-tertiary); }
.chip-sm:focus-visible, .input:focus { outline: none; box-shadow: 0 0 0 2px var(--z2d-color-surface), 0 0 0 4px var(--z2d-accent); }

.panel { display: flex; flex-direction: column; gap: var(--z2d-space-4); }
.p-head { display: flex; align-items: center; gap: var(--z2d-space-1); margin: calc(-1 * var(--z2d-space-1)) calc(-1 * var(--z2d-space-2)) 0 0; }
.live {
  display: inline-flex; align-items: center; gap: var(--z2d-space-1-5);
  padding: var(--z2d-space-1) var(--z2d-space-2-5);
  border-radius: var(--z2d-radius-full);
  background: var(--z2d-color-surface-sunken);
  font-size: var(--z2d-text-xs); line-height: var(--z2d-leading-xs); font-weight: var(--z2d-weight-medium);
  color: var(--z2d-color-text-secondary); font-variant-numeric: tabular-nums;
}
.spacer { flex: 1; }
/* clicks mode: no voice, so no talking orb or listening hint (the orb returns for the thank-you) */
.panel[data-mode="clicks"]:not([data-phase="wrap-up"]) .orb, .panel[data-mode="clicks"] .hint { display: none; }
.panel[data-mode="clicks"] .caption { min-height: 0; }
/* recording indicator only while audio actually flows */
.panel:is([data-phase="connecting"],[data-phase="requesting-mic"],[data-phase="mic-denied"],[data-phase="wrap-up"],[data-phase="error"]) .live { visibility: hidden; }
.panel[data-phase="wrap-up"] .caption, .panel[data-phase="wrap-up"] .btn-end { display: none; }
.btn-end {
  height: var(--z2d-w-control-sm); padding: 0 var(--z2d-space-3);
  color: var(--z2d-color-danger); background: var(--z2d-color-danger-soft);
}
.btn-end:hover { background: color-mix(in oklab, var(--z2d-color-danger) 18%, white); color: var(--z2d-color-danger); }

.hero { display: flex; flex-direction: column; align-items: center; gap: var(--z2d-space-3); text-align: center; padding: var(--z2d-space-2) 0; }
.caption {
  min-height: calc(2 * var(--z2d-leading-base));
  font-size: var(--z2d-text-base); line-height: var(--z2d-leading-base); letter-spacing: var(--z2d-tracking-base);
  color: var(--z2d-color-text); font-weight: var(--z2d-weight-medium);
  max-width: 100%; text-wrap: balance;
}
.caption[data-who="user"] { color: var(--z2d-color-text-tertiary); }
.hint { margin-top: calc(-1 * var(--z2d-space-2)); }
.panel:not([data-phase="interview"]) .hint { display: none; }

/* compact hero while doing a task or rating: orb tucks in beside the caption */
.panel[data-phase="task"] .hero, .panel[data-phase="rating"] .hero {
  flex-direction: row; text-align: left; padding: 0; gap: var(--z2d-space-3);
}
.panel[data-phase="task"] .orb, .panel[data-phase="rating"] .orb { font-size: var(--z2d-w-orb-sm); }
.panel[data-phase="task"] .caption, .panel[data-phase="rating"] .caption {
  min-height: 0; font-size: var(--z2d-text-sm); line-height: var(--z2d-leading-sm); color: var(--z2d-color-text-secondary);
}

.stage:empty { display: none; }
.stage { display: flex; flex-direction: column; gap: var(--z2d-space-3); }

.task {
  display: flex; flex-direction: column; gap: var(--z2d-space-2);
  padding: var(--z2d-space-4);
  border-radius: var(--z2d-radius-xl);
  background-color: var(--z2d-w-accent-soft);
  transition: background-color var(--z2d-duration-slower) var(--z2d-ease-standard);
}
.eyebrow {
  font-size: var(--z2d-text-xs); line-height: var(--z2d-leading-xs);
  letter-spacing: var(--z2d-tracking-caps); text-transform: uppercase; font-weight: var(--z2d-weight-semibold);
  color: var(--z2d-color-accent-text);
  transition: color var(--z2d-duration-slower) var(--z2d-ease-standard);
}
.task-text { font-size: var(--z2d-text-base); line-height: var(--z2d-leading-base); font-weight: var(--z2d-weight-semibold); color: var(--z2d-color-text); }
.bone {
  display: block; height: var(--z2d-space-4); border-radius: var(--z2d-radius-full);
  background-color: color-mix(in oklab, var(--z2d-accent) 14%, transparent);
  animation: z2d-pulse 1.2s var(--z2d-ease-in-out) infinite;
}
.bone-short { width: 60%; }
@keyframes z2d-pulse { 50% { opacity: 0.45; } }
.btn:disabled { opacity: 0.45; cursor: default; box-shadow: none; }
.btn:disabled:active { scale: none; }
@media (prefers-reduced-motion: reduce) { .bone { animation: none; } }
.dots { display: flex; gap: var(--z2d-space-1); }
.dots i { width: var(--z2d-space-4); height: var(--z2d-space-1); border-radius: var(--z2d-radius-full); background: var(--z2d-color-border-strong); transition: background-color var(--z2d-duration-slow) var(--z2d-ease-standard); }
.dots i[data-on] { background-color: var(--z2d-accent); }

.scale { display: grid; grid-template-columns: repeat(7, 1fr); gap: var(--z2d-space-1-5); }
.chip {
  appearance: none; border: 0; cursor: pointer;
  height: var(--z2d-w-control-h); border-radius: var(--z2d-radius-lg);
  background: var(--z2d-color-surface-sunken); color: var(--z2d-color-text);
  font-weight: var(--z2d-weight-semibold); font-variant-numeric: tabular-nums;
  transition: background-color var(--z2d-duration-fast) var(--z2d-ease-standard), color var(--z2d-duration-fast) var(--z2d-ease-standard), scale var(--z2d-duration-base) var(--z2d-w-ease-pop), translate var(--z2d-duration-base) var(--z2d-w-ease-pop);
}
.chip:hover { background-color: var(--z2d-w-accent-soft); color: var(--z2d-color-accent-text); translate: 0 calc(-1 * var(--z2d-space-0-5)); }
.chip[aria-pressed="true"] { background-color: var(--z2d-accent); color: var(--z2d-w-on-accent); scale: 1.08; }
.scale-ends { display: flex; justify-content: space-between; font-size: var(--z2d-text-xs); line-height: var(--z2d-leading-xs); color: var(--z2d-color-text-tertiary); }

.thanks { display: flex; flex-direction: column; align-items: center; text-align: center; gap: var(--z2d-space-2); }
.reward {
  display: inline-flex; align-items: center; gap: var(--z2d-space-1-5);
  padding: var(--z2d-space-1-5) var(--z2d-space-3);
  border-radius: var(--z2d-radius-full);
  background-color: var(--z2d-w-accent-soft); color: var(--z2d-color-accent-text);
  font-weight: var(--z2d-weight-semibold);
}
.reward svg { width: var(--z2d-space-4); height: var(--z2d-space-4); }

/* confetti-ish sparkles around the orb on wrap-up */
.hero { position: relative; }
.spark {
  position: absolute; left: 50%; top: 40%;
  width: var(--z2d-space-1-5); height: var(--z2d-space-1-5); border-radius: var(--z2d-radius-full);
  background-color: var(--z2d-accent);
  animation: z2d-spark var(--z2d-duration-slower) var(--z2d-ease-out) both;
  pointer-events: none;
}
.spark:nth-child(3n) { background-color: color-mix(in oklab, var(--z2d-accent) 45%, white); }
.spark:nth-child(3n+1) { border-radius: var(--z2d-radius-xs); }
@keyframes z2d-spark {
  0% { opacity: 0; translate: -50% -50%; scale: 0.4; }
  20% { opacity: 1; }
  100% { opacity: 0; translate: calc(-50% + var(--dx)) calc(-50% + var(--dy)); scale: 1; rotate: var(--r); }
}
@media (prefers-reduced-motion: reduce) {
  .spark { display: none; }
  .chip:hover { translate: none; }
  .chip[aria-pressed="true"] { scale: none; }
}
`;
