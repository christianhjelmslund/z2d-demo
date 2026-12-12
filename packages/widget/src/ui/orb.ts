// The orb: a soft, breathing blob with a face. It is the widget's character:
// it blinks, glances around, looks at the pointer, smiles when you finish, and
// reacts to voice levels (agent → swells and "talks", user → ripples).
//
// Built from plain elements + CSS so the accent colour transitions smoothly
// (gradients can't animate, but background-color behind a static mask can).

export type Mood = "idle" | "happy" | "thinking" | "listening" | "speaking";

export interface Orb {
  el: HTMLElement;
  setMood(mood: Mood): void;
  /** 0..1 each. Smoothed internally. */
  setLevels(agent: number, user: number): void;
  /** -1..1 each: where the eyes look. null = back to idle glances. */
  look(x: number | null, y?: number): void;
}

export function createOrb(size: "sm" | "md" | "lg", mood: Mood = "idle"): Orb {
  const el = document.createElement("div");
  el.className = `orb orb-${size}`;
  el.dataset.mood = mood;
  el.setAttribute("aria-hidden", "true");
  el.innerHTML =
    `<div class="orb-ripple"></div>` +
    `<div class="orb-body">` +
    `<span class="orb-blob orb-blob-a"></span><span class="orb-blob orb-blob-b"></span><span class="orb-shine"></span>` +
    `<span class="orb-face"><i class="eye"></i><i class="eye"></i><b class="mouth"></b></span>` +
    `</div>`;

  let agent = 0;
  let user = 0;
  return {
    el,
    setMood(m) {
      el.dataset.mood = m;
    },
    setLevels(a, u) {
      // Fast attack, slower release: reads as speech, not jitter.
      agent += (a - agent) * (a > agent ? 0.6 : 0.18);
      user += (u - user) * (u > user ? 0.6 : 0.18);
      el.style.setProperty("--agent", agent.toFixed(3));
      el.style.setProperty("--user", user.toFixed(3));
    },
    look(x, y = 0) {
      if (x === null) {
        el.removeAttribute("data-look");
        return;
      }
      el.dataset.look = "";
      el.style.setProperty("--look-x", Math.max(-1, Math.min(1, x)).toFixed(2));
      el.style.setProperty("--look-y", Math.max(-1, Math.min(1, y)).toFixed(2));
    },
  };
}

/** Session-only orb styles (mouth, smile, voice ripple): shipped in the lazy chunk. */
export const ORB_SESSION_CSS = `
.mouth {
  display: block; flex-basis: 100%; max-width: 0.12em; margin-top: 0.03em;
  height: calc(var(--agent) * 0.09em); min-height: 0;
  border-radius: 0 0 0.06em 0.06em;
  background: var(--z2d-w-on-accent); opacity: 0.9;
  transition: height var(--z2d-duration-instant) linear;
}
.orb[data-mood="happy"] .eye {
  height: 0.06em; width: 0.11em; background: none;
  border: 0.028em solid var(--z2d-w-on-accent); border-bottom: 0;
  border-radius: 0.08em 0.08em 0 0; animation: none;
}
.orb-ripple {
  position: absolute; inset: 0; border-radius: 50%;
  box-shadow: 0 0 0 calc(var(--user) * 0.16em) var(--z2d-w-accent-glow);
  opacity: calc(0.25 + var(--user));
  transition: box-shadow var(--z2d-duration-instant) linear;
}
`;

export const ORB_CSS = `
.orb {
  --agent: 0; --user: 0; --look-x: 0; --look-y: 0;
  position: relative; flex: none;
  width: 1em; height: 1em;
  font-size: var(--z2d-w-orb-sm);
  transition: font-size var(--z2d-duration-slow) var(--z2d-ease-out);
}
.orb-md { font-size: var(--z2d-w-orb-md); }
.orb-lg { font-size: var(--z2d-w-orb-lg); }
.orb-body {
  position: absolute; inset: 0; overflow: hidden;
  border-radius: 50%;
  background-color: var(--z2d-accent);
  box-shadow: inset 0 -0.08em 0.16em color-mix(in oklab, var(--z2d-accent) 70%, black),
              0 0.1em 0.3em -0.06em var(--z2d-w-accent-glow);
  scale: calc(1 + var(--agent) * 0.12);
  transition: background-color var(--z2d-duration-slower) var(--z2d-ease-standard),
              box-shadow var(--z2d-duration-slower) var(--z2d-ease-standard),
              scale var(--z2d-duration-instant) linear;
  animation: z2d-morph 9s var(--z2d-ease-in-out) infinite, z2d-float 6s var(--z2d-ease-in-out) infinite;
}
.orb-blob { position: absolute; inset: -20%; transition: background-color var(--z2d-duration-slower) var(--z2d-ease-standard); }
.orb-blob-a {
  background-color: color-mix(in oklab, var(--z2d-accent) 45%, white);
  -webkit-mask-image: radial-gradient(circle at 30% 30%, #000 0, transparent 45%);
          mask-image: radial-gradient(circle at 30% 30%, #000 0, transparent 45%);
  animation: z2d-spin 14s linear infinite;
}
.orb-blob-b {
  background-color: var(--z2d-w-accent-hover);
  -webkit-mask-image: radial-gradient(circle at 72% 78%, #000 0, transparent 50%);
          mask-image: radial-gradient(circle at 72% 78%, #000 0, transparent 50%);
  animation: z2d-spin 19s linear infinite reverse;
}
@supports (color: oklch(from red l c h)) {
  .orb-blob-b { background-color: oklch(from var(--z2d-accent) calc(l + 0.06) c calc(h + 48)); }
}
.orb-shine {
  position: absolute; left: 16%; top: 10%; width: 46%; height: 30%;
  border-radius: 50%;
  background: radial-gradient(closest-side, rgb(255 255 255 / 0.75), rgb(255 255 255 / 0));
}
.orb-face {
  position: absolute; left: 50%; top: 50%;
  display: flex; flex-wrap: wrap; justify-content: center; align-items: center;
  gap: 0.02em 0.14em; width: 0.4em;
  translate: calc(-50% + var(--gx, 0) * 0.08em) calc(-46% + var(--gy, 0) * 0.06em);
  transition: translate var(--z2d-duration-slow) var(--z2d-ease-out);
  animation: z2d-glance 11s var(--z2d-ease-in-out) infinite;
}
.orb[data-look] .orb-face { animation: none; --gx: var(--look-x); --gy: var(--look-y); }
.eye {
  display: block; width: 0.085em; height: 0.15em;
  border-radius: var(--z2d-radius-full);
  background: var(--z2d-w-on-accent);
  transition: height var(--z2d-duration-base) var(--z2d-w-ease-pop), scale var(--z2d-duration-base) var(--z2d-w-ease-pop);
  animation: z2d-blink 5.2s infinite;
}
.eye + .eye { animation-delay: 0.04s; }
.orb[data-mood="thinking"] .orb-face { animation: none; --gx: 0.8; --gy: -0.9; }
.orb[data-mood="thinking"] .orb-body { animation-duration: 3s, 6s; }
.orb[data-mood="listening"] .eye { scale: 1.12; }
@keyframes z2d-morph {
  0%, 100% { border-radius: 50% 50% 50% 50% / 50% 50% 50% 50%; }
  33% { border-radius: 54% 46% 52% 48% / 47% 53% 47% 53%; }
  66% { border-radius: 47% 53% 46% 54% / 53% 47% 52% 48%; }
}
@keyframes z2d-float { 0%, 100% { translate: 0 0; } 50% { translate: 0 -0.03em; } }
@keyframes z2d-spin { to { rotate: 1turn; } }
@keyframes z2d-blink { 0%, 93%, 100% { scale: 1 1; } 95.5% { scale: 1 0.1; } }
@keyframes z2d-glance {
  0%, 30%, 100% { translate: -50% -46%; }
  36%, 50% { translate: calc(-50% + 0.06em) -46%; }
  56%, 70% { translate: calc(-50% - 0.05em) calc(-46% + 0.02em); }
  76% { translate: -50% -46%; }
}
@media (prefers-reduced-motion: reduce) {
  .orb-body, .orb-blob, .orb-face { animation: none; }
  .orb-body { scale: 1; }
}
`;
