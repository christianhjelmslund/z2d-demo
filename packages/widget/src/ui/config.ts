// Reads the customer's <script> tag. Every attribute is optional except
// data-project:
//
//   <script src=".../z2d.js" async
//     data-project="acme"            project id
//     data-color="#ff5a36"           brand accent, any CSS colour
//     data-feature="the new search"  "Chat with us about <feature>"
//     data-reward="€20 credit"       "…and get <reward>"
//     data-minutes="10"              "Got <minutes> minutes?"
//     data-delay="1500"              ms before the invite appears; "off" = only z2d("show")
//     data-snooze-days="14"          how long "Not now" hides the invite
//     data-mode="clicks"             no mic: tasks, rating and click log only (default "voice")
//     data-ask="age,role"            optional profile questions after consent
//     data-engine="fake"             force the scripted demo session
//     data-demo                      demo mode (or ?z2d-demo): launcher always visible, no snooze
//   ></script>

export const ASK_KEYS = ["age", "role"] as const;
export type AskKey = (typeof ASK_KEYS)[number];

export interface WidgetConfig {
  projectId: string;
  color?: string;
  feature?: string;
  reward?: string;
  minutes: number;
  /** ms before auto-showing; null = wait for z2d("show") */
  delay: number | null;
  snoozeDays: number;
  engine: "auto" | "fake";
  /** Launcher always visible; Not now / End / Done collapse to it; nothing is snoozed. */
  demo: boolean;
  mode: "voice" | "clicks";
  /** Profile questions to ask after consent (data-ask). */
  ask: AskKey[];
  /** Base URL the lazy session chunk is loaded from. */
  base: string;
}

function findScript(): HTMLScriptElement | null {
  const cur = document.currentScript;
  if (cur instanceof HTMLScriptElement && cur.dataset.project !== undefined) return cur;
  return (
    document.querySelector<HTMLScriptElement>("script[src*='z2d'][data-project]") ??
    document.querySelector<HTMLScriptElement>("script[data-project]")
  );
}

const num = (v: string | undefined, fallback: number) => {
  const n = v === undefined || v === "" ? NaN : Number(v);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
};

export function readConfig(): WidgetConfig {
  const el = findScript();
  const d = el?.dataset ?? {};
  let base = location.href;
  try {
    if (el?.src) base = new URL(".", el.src).href;
  } catch {
    /* keep page URL */
  }
  const urlEngine = /[?&]z2d-engine=fake\b/.test(location.search);
  return {
    projectId: d.project || "unknown",
    color: d.color || undefined,
    feature: d.feature?.trim() || undefined,
    reward: d.reward?.trim() || undefined,
    minutes: num(d.minutes, 10),
    delay: d.delay === "off" ? null : num(d.delay, 1500),
    snoozeDays: num(d.snoozeDays, 14),
    engine: d.engine === "fake" || urlEngine ? "fake" : "auto",
    mode: d.mode === "clicks" ? "clicks" : "voice",
    ask: (d.ask ?? "")
      .split(",")
      .map((k) => k.trim().toLowerCase())
      .filter((k, i, all): k is AskKey => (ASK_KEYS as readonly string[]).includes(k) && all.indexOf(k) === i),
    demo: d.demo !== undefined || /[?&]z2d-demo\b/.test(location.search),
    base,
  };
}
