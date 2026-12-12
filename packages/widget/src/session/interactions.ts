// Page interaction log, Hotjar-style but minimal: plain DOM listeners record
// clicks, hovers on controls and page changes with timestamps. From that log we
// derive a few short "signals" for the agent, e.g.
//   hovered "Export" 3x without clicking
// Never reads input values. Events inside the widget's own root are ignored.

export type InteractionType = "click" | "hover" | "page";

export interface Interaction {
  type: InteractionType;
  /** ms since start */
  at: number;
  /** Short label of the element ("\"Export\"", "a button#save"), or the path for "page". */
  target: string;
  /** Page path when it happened. */
  path: string;
}

export interface Signal {
  kind: "rage-click" | "repeated-hover";
  text: string;
  at: number;
}

export interface InteractionOptions {
  onSignal(signal: Signal): void;
  /** Selector of our own UI root; events inside it are ignored. */
  ignoreSelector?: string;
  /** Min ms before the same signal repeats. Default 30000. */
  repeatGapMs?: number;
}

export interface InteractionLog {
  stop(): void;
  /** Full log, for upload. */
  entries(): Interaction[];
  /** ms since the last click/key/scroll on the page. */
  idleFor(): number;
}

const CONTROLS =
  "a,button,input,select,textarea,summary,label,[role=button],[role=link],[role=tab],[role=menuitem],[onclick]";
const RAGE_CLICKS = 3;
const RAGE_WINDOW_MS = 1000;
const HOVER_DWELL_MS = 300;
const HOVER_COUNT = 3;
const HOVER_WINDOW_MS = 30_000;
const MAX_ENTRIES = 5000;

/** Short human label for an element, never its value. */
export function describeElement(el: Element | null): string {
  if (!el) return "something";
  const tag = el.tagName.toLowerCase();
  let label = (el.getAttribute("aria-label") || el.getAttribute("title") || "").trim();
  if (!label && tag !== "input" && tag !== "textarea" && tag !== "select") {
    label = (el.textContent || "").replace(/\s+/g, " ").trim();
  }
  if (!label) label = el.getAttribute("placeholder") || el.getAttribute("name") || "";
  if (label.length > 40) label = label.slice(0, 37) + "...";
  return label ? `"${label}"` : `a ${tag}${el.id ? "#" + el.id : ""}`;
}

export function startInteractionLog(opts: InteractionOptions): InteractionLog {
  const t0 = Date.now();
  const now = () => Date.now() - t0;
  const repeatGap = opts.repeatGapMs ?? 30_000;
  const log: Interaction[] = [];
  const lastSignal = new Map<string, number>();
  let lastActivity = 0;
  let path = location.pathname + location.hash;

  const add = (type: InteractionType, target: string) => {
    if (log.length < MAX_ENTRIES) log.push({ type, at: now(), target, path });
  };
  const signal = (kind: Signal["kind"], key: string, text: string) => {
    const t = now();
    if (t - (lastSignal.get(kind + key) ?? -Infinity) < repeatGap) return;
    lastSignal.set(kind + key, t);
    opts.onSignal({ kind, text, at: t });
  };
  const fromPage = (e: Event): Element | null => {
    const el = e.target instanceof Element ? e.target : null;
    if (!el || (opts.ignoreSelector && el.closest(opts.ignoreSelector))) return null;
    return el;
  };

  // Clicks (+ rage clicks: 3 on the same thing within 1s)
  let recentClicks: { t: number; target: string }[] = [];
  function onClick(e: Event) {
    const el = fromPage(e);
    if (!el) return;
    lastActivity = now();
    checkPage();
    const control = el.closest(CONTROLS) ?? el;
    const target = describeElement(control);
    add("click", target);
    hovers.delete(target);
    const t = now();
    recentClicks = recentClicks.filter((c) => t - c.t < RAGE_WINDOW_MS && c.target === target);
    recentClicks.push({ t, target });
    if (recentClicks.length >= RAGE_CLICKS) {
      signal("rage-click", target, `clicked ${target} ${recentClicks.length}x in a row quickly`);
    }
  }

  // Hovers on controls that last ≥300ms (+ repeated hover without a click)
  const hovers = new Map<string, number[]>();
  let hoverEl: Element | null = null;
  let hoverStart = 0;
  function onOver(e: Event) {
    const el = fromPage(e)?.closest(CONTROLS) ?? null;
    if (el === hoverEl) return;
    if (hoverEl && now() - hoverStart >= HOVER_DWELL_MS) {
      const target = describeElement(hoverEl);
      add("hover", target);
      const t = now();
      const list = (hovers.get(target) ?? []).filter((h) => t - h < HOVER_WINDOW_MS);
      list.push(t);
      hovers.set(target, list);
      if (list.length >= HOVER_COUNT) signal("repeated-hover", target, `hovered ${target} ${list.length}x without clicking`);
    }
    hoverEl = el;
    hoverStart = now();
  }

  // Page changes (SPA route changes included: checked on events and every second)
  function checkPage() {
    const p = location.pathname + location.hash;
    if (p === path) return;
    path = p;
    add("page", p);
  }
  const pageTimer = setInterval(checkPage, 1000);
  const onActivity = (e: Event) => {
    if (fromPage(e)) lastActivity = now();
  };

  const capture = { capture: true, passive: true } as const;
  document.addEventListener("click", onClick, capture);
  document.addEventListener("mouseover", onOver, capture);
  document.addEventListener("keydown", onActivity, capture);
  document.addEventListener("scroll", onActivity, capture);
  window.addEventListener("popstate", checkPage);
  window.addEventListener("hashchange", checkPage);
  add("page", path);

  let stopped = false;
  return {
    stop() {
      if (stopped) return;
      stopped = true;
      document.removeEventListener("click", onClick, capture);
      document.removeEventListener("mouseover", onOver, capture);
      document.removeEventListener("keydown", onActivity, capture);
      document.removeEventListener("scroll", onActivity, capture);
      window.removeEventListener("popstate", checkPage);
      window.removeEventListener("hashchange", checkPage);
      clearInterval(pageTimer);
    },
    entries: () => log.slice(),
    idleFor: () => now() - lastActivity,
  };
}
