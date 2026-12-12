// "Try it out": loads the real widget on this page and opens a session.
// Swatches + a native colour input re-theme it through z2d("theme", { color }).

import { onAccent } from "@z2d/design-system";

const WIDGET_URL: string = import.meta.env.VITE_Z2D_WIDGET_URL ?? "http://localhost:5181/z2d.js";

const SWATCHES = ["#5e5ce6", "#0a84ff", "#1f9d55", "#ff5a36", "#e8467c", "#1d1d1f"];

type Z2D = (cmd: string, arg?: unknown) => unknown;
const z2d = (): Z2D | undefined => (window as Window & { z2d?: Z2D }).z2d;

export function mountTry(): void {
  let color = SWATCHES[0];

  // Load the widget the way a customer would: one script tag. Invite only on demand.
  const s = document.createElement("script");
  s.src = WIDGET_URL;
  s.async = true;
  Object.assign(s.dataset, {
    project: "landing-demo",
    color,
    feature: "z2d",
    minutes: "2",
    delay: "off",
    snoozeDays: "0",
    engine: "fake",
  });
  s.onerror = () => setHint(`Widget build not reachable at ${WIDGET_URL}. Start it with: pnpm cdn`);
  document.body.appendChild(s);

  document.querySelectorAll<HTMLButtonElement>("[data-try]").forEach((b) =>
    b.addEventListener("click", () => {
      const api = z2d();
      if (api) api("show", { force: true });
      else setHint("The widget is still loading. Try again in a second.");
    }),
  );

  // Swatches + custom colour
  const group = document.querySelector<HTMLElement>("[data-swatches]");
  if (!group) return;
  const buttons = SWATCHES.map((c) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "swatch";
    b.setAttribute("role", "radio");
    b.setAttribute("aria-label", c);
    b.style.setProperty("--c", c);
    b.addEventListener("click", () => select(c));
    group.appendChild(b);
    return b;
  });
  const custom = document.createElement("label");
  custom.className = "swatch swatch--custom";
  custom.title = "Custom colour";
  custom.innerHTML = `<input type="color" value="${color}" aria-label="Custom colour">`;
  const input = custom.querySelector("input")!;
  input.addEventListener("input", () => select(input.value));
  group.appendChild(custom);

  function select(c: string) {
    color = c;
    buttons.forEach((b, i) => b.setAttribute("aria-checked", String(SWATCHES[i] === c)));
    custom.setAttribute("aria-checked", String(!SWATCHES.includes(c)));
    // page mockups use the widget layer too
    document.documentElement.style.setProperty("--z2d-accent", c);
    document.documentElement.style.setProperty("--z2d-w-on-accent", onAccent(c));
    z2d()?.("theme", { color: c });
  }
  select(color);
}

function setHint(text: string) {
  const el = document.querySelector<HTMLElement>("[data-status]");
  if (el) el.textContent = text;
}
