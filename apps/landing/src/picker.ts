// Brand-colour picker + live preview of the REAL widget build.
//
// The preview is a same-origin iframe (srcdoc) holding a small example product page
// with the customer snippet in it, so the widget's fixed positioning stays inside
// the frame. Colour changes go through the widget's public theming API:
//   1. `data-color` on the script tag (initial colour)
//   2. `window.z2d("theme", { color })` (live re-theme)
// If the loaded build has no `z2d` global yet, we fall back to reloading the frame
// with a new `data-color`.

import tokensUrl from "@z2d/design-system/tokens.css?url";

const WIDGET_URL: string = import.meta.env.VITE_Z2D_WIDGET_URL ?? "http://localhost:5181/z2d.js";

export const SWATCHES = [
  { name: "Indigo", color: "#5e5ce6" },
  { name: "Ocean", color: "#0a84ff" },
  { name: "Teal", color: "#0fa3a3" },
  { name: "Green", color: "#1f9d55" },
  { name: "Lime", color: "#84cc16" },
  { name: "Amber", color: "#f5a524" },
  { name: "Coral", color: "#ff5a36" },
  { name: "Rose", color: "#e8467c" },
  { name: "Grape", color: "#9b51e0" },
  { name: "Graphite", color: "#1d1d1f" },
] as const;

type Z2D = (cmd: string, arg?: unknown) => unknown;
type FrameWindow = Window & { z2d?: Z2D };

const esc = (s: string) => s.replace(/[&"<>]/g, (c) => ({ "&": "&amp;", '"': "&quot;", "<": "&lt;", ">": "&gt;" })[c]!);

function previewDoc(color: string): string {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<link rel="stylesheet" href="${esc(new URL(tokensUrl, location.href).href)}">
<style>
  body { margin: 0; font-family: var(--z2d-font-sans); color: var(--z2d-color-text); background: var(--z2d-color-bg-subtle); -webkit-font-smoothing: antialiased; }
  .top { display: flex; align-items: center; gap: var(--z2d-space-3); padding: var(--z2d-space-4) var(--z2d-space-6); background: var(--z2d-color-surface); box-shadow: 0 1px 0 var(--z2d-color-border); font-weight: var(--z2d-weight-semibold); font-size: var(--z2d-text-sm); }
  .logo { width: var(--z2d-space-5); height: var(--z2d-space-5); border-radius: var(--z2d-radius-sm); background: linear-gradient(135deg, var(--z2d-neutral-700), var(--z2d-neutral-900)); }
  .top nav { margin-left: auto; display: flex; gap: var(--z2d-space-5); font-weight: var(--z2d-weight-regular); color: var(--z2d-color-text-secondary); }
  main { padding: var(--z2d-space-8) var(--z2d-space-6); display: grid; gap: var(--z2d-space-4); max-width: 44rem; }
  h1 { margin: 0; font-size: var(--z2d-text-2xl); letter-spacing: var(--z2d-tracking-2xl); }
  p { margin: 0; color: var(--z2d-color-text-secondary); font-size: var(--z2d-text-sm); }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(10rem, 1fr)); gap: var(--z2d-space-3); }
  .card { height: var(--z2d-space-24); border-radius: var(--z2d-radius-lg); background: var(--z2d-color-surface); box-shadow: var(--z2d-shadow-ring); }
  .bar { height: var(--z2d-space-2); width: 60%; margin: var(--z2d-space-4); border-radius: var(--z2d-radius-full); background: var(--z2d-neutral-200); }
  .bar + .bar { width: 35%; margin-top: 0; }
</style></head>
<body>
  <div class="top"><span class="logo"></span>Acme Analytics<nav><span>Overview</span><span>Reports</span><span>Settings</span></nav></div>
  <main>
    <h1>Reports</h1>
    <p>Build, schedule and export reports for your team.</p>
    <div class="grid">${'<div class="card"><div class="bar"></div><div class="bar"></div></div>'.repeat(6)}</div>
  </main>
  <script src="${esc(WIDGET_URL)}" async
    data-project="landing-preview"
    data-color="${esc(color)}"
    data-feature="the new reports"
    data-reward="a month of Pro"
    data-minutes="2"
    data-delay="500"
    data-snooze-days="0"
    data-engine="fake"></script>
</body></html>`;
}

export function mountPicker(opts: { onChange(color: string): void }): void {
  const group = document.querySelector<HTMLElement>("[data-swatches]");
  const custom = document.querySelector<HTMLInputElement>("[data-custom]");
  const customLabel = custom?.closest<HTMLElement>(".custom");
  const hex = document.querySelector<HTMLElement>("[data-hex]");
  const snippetColor = document.querySelector<HTMLElement>("[data-snippet-color]");
  const frame = document.querySelector<HTMLIFrameElement>("[data-preview]");
  const status = document.querySelector<HTMLElement>("[data-status]");
  const replay = document.querySelector<HTMLButtonElement>("[data-replay]");
  if (!group || !frame) return;

  let color: string = SWATCHES[0].color;
  let reloadTimer: number | undefined;

  // ---- swatches (a radiogroup with roving tabindex)
  const buttons = SWATCHES.map((s, i) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "swatch";
    b.setAttribute("role", "radio");
    b.setAttribute("aria-label", s.name);
    b.title = s.name;
    b.style.setProperty("--c", s.color);
    b.addEventListener("click", () => select(s.color));
    b.addEventListener("keydown", (e) => {
      const d = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
      if (!d) return;
      e.preventDefault();
      const next = buttons[(i + d + buttons.length) % buttons.length];
      next.focus();
      next.click();
    });
    group.appendChild(b);
    return b;
  });

  custom?.addEventListener("input", () => select(custom.value, { live: true }));
  custom?.addEventListener("change", () => select(custom.value));

  function select(next: string, { live = false } = {}) {
    color = next.toLowerCase();
    const idx = SWATCHES.findIndex((s) => s.color === color);
    buttons.forEach((b, i) => {
      b.setAttribute("aria-checked", String(i === idx));
      b.tabIndex = i === idx || (idx === -1 && i === 0) ? 0 : -1;
    });
    customLabel?.classList.toggle("is-active", idx === -1);
    if (custom && idx !== -1) custom.value = color;
    if (hex) hex.textContent = color.toUpperCase();
    if (snippetColor) snippetColor.textContent = `"${color}"`;
    opts.onChange(color);
    applyToWidget(live);
  }

  // ---- drive the real widget
  function frameWin(): FrameWindow | null {
    try {
      return frame!.contentWindow as FrameWindow | null;
    } catch {
      return null;
    }
  }

  function applyToWidget(live: boolean) {
    const win = frameWin();
    if (typeof win?.z2d === "function") {
      try {
        win.z2d("theme", { color });
        return;
      } catch (err) {
        console.warn("[landing] z2d theme call failed", err);
      }
    }
    // No theming API in this build: reload with a new data-color (debounced while dragging).
    window.clearTimeout(reloadTimer);
    reloadTimer = window.setTimeout(load, live ? 350 : 0);
  }

  function load() {
    setStatus("Loading the widget…");
    frame!.srcdoc = previewDoc(color);
  }

  function setStatus(text: string, kind: "live" | "warn" | "" = "") {
    if (!status) return;
    status.textContent = text;
    status.classList.toggle("is-live", kind === "live");
    status.classList.toggle("is-warn", kind === "warn");
  }

  frame.addEventListener("load", () => {
    const win = frameWin();
    if (!win || !frame.srcdoc) return;
    // The widget script is async: give it a moment to boot before reporting.
    let tries = 0;
    const check = () => {
      const hasApi = typeof win.z2d === "function";
      const mounted = !!win.document.getElementById("z2d-root");
      if (hasApi) {
        setStatus("Live: the real widget, themed with z2d(\"theme\", { color })", "live");
      } else if (mounted && tries > 6) {
        setStatus("Live widget loaded. This build has no z2d() API yet, so colour changes reload the preview.", "warn");
      } else if (tries > 12) {
        setStatus(`Couldn’t reach the widget build at ${WIDGET_URL}. Start it with: pnpm cdn`, "warn");
      } else {
        tries++;
        window.setTimeout(check, 250);
      }
    };
    check();
  });

  replay?.addEventListener("click", load);

  // Initial state; load the frame only once it's near the viewport.
  select(color);
  window.clearTimeout(reloadTimer);
  const io = new IntersectionObserver(
    (entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      io.disconnect();
      load();
    },
    { rootMargin: "400px" },
  );
  io.observe(frame);
}
