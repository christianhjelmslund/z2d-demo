// Loader styles: dock, card, buttons, invite, consent, minimised bubble.
// Session-panel styles ship with the lazy chunk (src/ui/panel/styles.ts).
// Only design-system variables here: no raw sizes or colours.

export const BASE_CSS = `
:host { all: initial; }
*, *::before, *::after { box-sizing: border-box; }
[hidden] { display: none !important; }
button { font: inherit; color: inherit; margin: 0; }
p, h2, ul { margin: 0; padding: 0; }

.dock {
  position: fixed; right: var(--z2d-w-inset); bottom: var(--z2d-w-inset);
  z-index: var(--z2d-z-widget);
  display: flex; flex-direction: column; align-items: flex-end;
  font-family: var(--z2d-font-sans);
  font-size: var(--z2d-text-sm); line-height: var(--z2d-leading-sm);
  color: var(--z2d-color-text);
  -webkit-font-smoothing: antialiased; -moz-osx-font-smoothing: grayscale;
  text-align: left; letter-spacing: var(--z2d-tracking-sm);
  pointer-events: none;
}
.dock > * { pointer-events: auto; }

/* ---------- card ---------- */
.card {
  position: relative;
  width: var(--z2d-w-card-width);
  max-width: calc(100vw - 2 * var(--z2d-w-inset));
  border-radius: var(--z2d-w-radius-card);
  background: color-mix(in oklab, var(--z2d-color-surface) 90%, transparent);
  -webkit-backdrop-filter: saturate(1.8) blur(var(--z2d-blur-lg));
          backdrop-filter: saturate(1.8) blur(var(--z2d-blur-lg));
  box-shadow: var(--z2d-w-shadow-float), var(--z2d-shadow-ring);
  overflow: hidden;
  transform-origin: 100% 100%;
}
.card::before { /* a whisper of brand colour at the top */
  content: ""; position: absolute; inset: 0 0 auto; height: var(--z2d-space-32);
  background-color: var(--z2d-w-accent-soft);
  -webkit-mask-image: linear-gradient(#000, transparent);
          mask-image: linear-gradient(#000, transparent);
  transition: background-color var(--z2d-duration-slower) var(--z2d-ease-standard);
  pointer-events: none;
}
.card:focus { outline: none; }
.view { position: relative; padding: var(--z2d-space-5); }
.handle { display: none; }

.title {
  font-family: var(--z2d-font-display);
  font-size: var(--z2d-text-lg); line-height: var(--z2d-leading-lg);
  letter-spacing: var(--z2d-tracking-lg); font-weight: var(--z2d-weight-semibold);
}
.body { color: var(--z2d-color-text-secondary); }
.em { color: var(--z2d-color-accent-text); font-weight: var(--z2d-weight-semibold); transition: color var(--z2d-duration-slower) var(--z2d-ease-standard); }
.meta {
  display: flex; align-items: center; justify-content: center; gap: var(--z2d-space-1-5);
  font-size: var(--z2d-text-xs); line-height: var(--z2d-leading-xs); letter-spacing: var(--z2d-tracking-xs);
  color: var(--z2d-color-text-tertiary);
}
.meta svg { width: var(--z2d-space-3); height: var(--z2d-space-3); }
.sr { position: absolute; width: var(--z2d-space-px); height: var(--z2d-space-px); overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }

/* ---------- buttons ---------- */
.btn {
  appearance: none; border: 0; cursor: pointer;
  display: inline-flex; align-items: center; justify-content: center; gap: var(--z2d-space-2);
  height: var(--z2d-w-control-h); padding: 0 var(--z2d-space-4);
  border-radius: var(--z2d-w-radius-control);
  font-weight: var(--z2d-weight-semibold); white-space: nowrap;
  background: transparent;
  transition: background-color var(--z2d-duration-fast) var(--z2d-ease-standard),
              color var(--z2d-duration-slower) var(--z2d-ease-standard),
              box-shadow var(--z2d-duration-base) var(--z2d-ease-standard),
              scale var(--z2d-duration-fast) var(--z2d-ease-standard);
  -webkit-tap-highlight-color: transparent;
}
.btn:active { scale: 0.97; }
.btn:focus-visible, .icon-btn:focus-visible, .bubble:focus-visible, .chip:focus-visible {
  outline: none; box-shadow: 0 0 0 2px var(--z2d-color-surface), 0 0 0 4px var(--z2d-accent);
}
.btn svg { width: var(--z2d-space-4); height: var(--z2d-space-4); flex: none; }
.btn-primary {
  flex: 1;
  background-color: var(--z2d-accent); color: var(--z2d-w-on-accent);
  box-shadow: var(--z2d-w-shadow-accent);
  transition: background-color var(--z2d-duration-slower) var(--z2d-ease-standard),
              color var(--z2d-duration-slower) var(--z2d-ease-standard),
              box-shadow var(--z2d-duration-base) var(--z2d-ease-standard),
              scale var(--z2d-duration-fast) var(--z2d-ease-standard);
}
.btn-primary:hover { background-color: var(--z2d-w-accent-hover); }
.btn-primary .arrow { transition: translate var(--z2d-duration-base) var(--z2d-w-ease-pop); }
.btn-primary:hover .arrow { translate: var(--z2d-space-0-5) 0; }
.btn-ghost { color: var(--z2d-color-text-secondary); }
.btn-ghost:hover { background: var(--z2d-color-border); color: var(--z2d-color-text); }
.btn-soft { background-color: var(--z2d-color-surface-sunken); }
.btn-soft:hover { background-color: var(--z2d-color-border-strong); }

.icon-btn {
  appearance: none; border: 0; cursor: pointer; flex: none;
  display: inline-grid; place-items: center;
  width: var(--z2d-w-control-sm); height: var(--z2d-w-control-sm);
  border-radius: var(--z2d-radius-full);
  background: transparent; color: var(--z2d-color-text-tertiary);
  transition: background-color var(--z2d-duration-fast) var(--z2d-ease-standard), color var(--z2d-duration-fast) var(--z2d-ease-standard);
}
.icon-btn:hover { background: var(--z2d-color-border); color: var(--z2d-color-text); }
.icon-btn svg { width: var(--z2d-space-4); height: var(--z2d-space-4); }

.row { display: flex; align-items: center; gap: var(--z2d-space-2); }
.stack { display: flex; flex-direction: column; gap: var(--z2d-space-4); }
.center { align-items: center; text-align: center; }
.between { justify-content: space-between; }
.btn-block { flex: 1; }

/* ---------- invite ---------- */
.invite-head { display: flex; gap: var(--z2d-space-3); align-items: flex-start; }
.invite-text { flex: 1; display: flex; flex-direction: column; gap: var(--z2d-space-1); padding-top: var(--z2d-space-0-5); }
.invite-head .icon-btn { margin: calc(-1 * var(--z2d-space-1)) calc(-1 * var(--z2d-space-2)) 0 0; }

/* ---------- consent ---------- */
.consent-head { display: flex; gap: var(--z2d-space-3); align-items: center; }
.points { list-style: none; display: flex; flex-direction: column; gap: var(--z2d-space-2-5); }
.points li { display: flex; gap: var(--z2d-space-3); align-items: flex-start; color: var(--z2d-color-text-secondary); }
.points .ic {
  flex: none; display: grid; place-items: center;
  width: var(--z2d-space-7); height: var(--z2d-space-7); border-radius: var(--z2d-radius-full);
  background-color: var(--z2d-w-accent-soft); color: var(--z2d-color-accent-text);
  transition: background-color var(--z2d-duration-slower) var(--z2d-ease-standard), color var(--z2d-duration-slower) var(--z2d-ease-standard);
}
.points .ic svg { width: var(--z2d-space-3); height: var(--z2d-space-3); }
.points strong { color: var(--z2d-color-text); font-weight: var(--z2d-weight-semibold); }
.points li > span:last-child { padding-top: var(--z2d-space-1); }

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

/* ---------- minimised bubble ---------- */
.bubble {
  appearance: none; border: 0; padding: 0; cursor: pointer; background: none;
  position: relative; border-radius: var(--z2d-radius-full);
  font-size: var(--z2d-w-orb-md);
  transition: scale var(--z2d-duration-base) var(--z2d-w-ease-pop);
  -webkit-tap-highlight-color: transparent;
}
.bubble:hover { scale: 1.06; }
.bubble:active { scale: 0.96; }
.bubble .orb { font-size: inherit; filter: drop-shadow(0 var(--z2d-space-2) var(--z2d-space-4) var(--z2d-w-accent-glow)); }
.badge {
  position: absolute; right: 72%; top: calc(-1 * var(--z2d-space-1));
  display: inline-flex; align-items: center; gap: var(--z2d-space-1);
  padding: var(--z2d-space-0-5) var(--z2d-space-2);
  border-radius: var(--z2d-radius-full);
  background: var(--z2d-color-surface); color: var(--z2d-color-text);
  box-shadow: var(--z2d-shadow-md), var(--z2d-shadow-ring);
  font-size: var(--z2d-text-xs); line-height: var(--z2d-leading-xs); font-weight: var(--z2d-weight-semibold);
  white-space: nowrap;
}
.badge:empty { display: none; }
.rec { width: var(--z2d-space-1-5); height: var(--z2d-space-1-5); border-radius: 50%; background: var(--z2d-color-danger); animation: z2d-rec 1.6s var(--z2d-ease-in-out) infinite; }
@keyframes z2d-rec { 50% { opacity: 0.35; } }

/* ---------- staggered content entrance ---------- */
.enter > * { animation: z2d-rise var(--z2d-duration-slow) var(--z2d-ease-out) both; }
.enter > *:nth-child(2) { animation-delay: 50ms; }
.enter > *:nth-child(3) { animation-delay: 100ms; }
.enter > *:nth-child(4) { animation-delay: 150ms; }
.enter > *:nth-child(5) { animation-delay: 200ms; }
@keyframes z2d-rise { from { opacity: 0; translate: 0 var(--z2d-space-2); } }

/* ---------- narrow screens: bottom sheet ---------- */
@media (max-width: 520px) {
  .dock { left: 0; right: 0; bottom: 0; }
  .dock[data-min] { left: auto; right: var(--z2d-w-inset); bottom: var(--z2d-w-inset); }
  .card {
    width: 100%; max-width: none;
    border-radius: var(--z2d-w-radius-card) var(--z2d-w-radius-card) 0 0;
    transform-origin: 50% 100%;
  }
  .view { padding: var(--z2d-space-2) var(--z2d-space-5) calc(var(--z2d-space-5) + env(safe-area-inset-bottom, 0px)); }
  .handle {
    display: block; width: var(--z2d-w-handle); height: var(--z2d-space-1);
    margin: var(--z2d-space-2) auto var(--z2d-space-1);
    border-radius: var(--z2d-radius-full); background: var(--z2d-color-border-strong);
  }
  .btn { height: calc(var(--z2d-w-control-h) + var(--z2d-space-1)); }
}

@media (prefers-reduced-motion: reduce) {
  .enter > * { animation: z2d-fade var(--z2d-duration-fast) linear both; animation-delay: 0ms !important; }
  .btn:active, .bubble:hover, .bubble:active { scale: none; }
  .rec { animation: none; }
}
@keyframes z2d-fade { from { opacity: 0; } }
`;
