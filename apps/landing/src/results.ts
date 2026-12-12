// Results page: results.html?project=<id>. Polls GET /v1/projects/:id/sessions every 3 s
// and renders sessions newest first; new ones animate in.
//
// Tolerant to two shapes: the session list item may carry `tasks` and `summary`
// directly (Worker API), or nested under `result` once processed. Before a result
// exists the card shows "Processing…".

import "./styles.css";

import { API_URL } from "./urls";
const POLL_MS = 3000;

type Outcome = "completed" | "false-success" | "stuck" | "abandoned" | string;
interface TaskResult {
  taskId?: string;
  prompt?: string;
  outcome?: Outcome;
  ease?: number | null;
}
interface Session {
  id?: string;
  sessionId?: string;
  createdAt?: number | string;
  mode?: "voice" | "clicks" | string;
  profile?: Record<string, string>;
  status?: string;
  tasks?: TaskResult[];
  summary?: string;
  result?: { tasks?: TaskResult[]; summary?: string };
}

const OUTCOME: Record<string, { label: string; cls: string }> = {
  completed: { label: "Completed", cls: "ok" },
  "false-success": { label: "Said done, wasn’t", cls: "no" },
  stuck: { label: "Stuck", cls: "warn" },
  abandoned: { label: "Abandoned", cls: "no" },
};

const $ = <T extends Element>(s: string) => document.querySelector<T>(s)!;
const esc = (s: string) => s.replace(/[&"<>]/g, (c) => ({ "&": "&amp;", '"': "&quot;", "<": "&lt;", ">": "&gt;" })[c]!);

const project = new URLSearchParams(location.search).get("project") ?? "";
const feed = $<HTMLOListElement>("[data-feed]");
const empty = $<HTMLElement>("[data-empty]");
const live = $<HTMLElement>("[data-live]");
const liveText = $<HTMLElement>("[data-live-text]");
const title = $<HTMLElement>("[data-title]");
const seen = new Map<string, string>(); // id → rendered html, to only touch changed cards

if (!project) {
  title.textContent = "No project selected";
  setLive("Open this page from “Watch results live” after generating a snippet.", "warn");
} else {
  title.textContent = "Live sessions";
  void poll();
  setInterval(poll, POLL_MS);
}

async function poll(): Promise<void> {
  try {
    const res = await fetch(`${API_URL}/v1/projects/${encodeURIComponent(project)}/sessions`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const { sessions = [] } = (await res.json()) as { sessions?: Session[] };
    render(sessions);
    setLive(`Live · project ${project} · ${sessions.length} session${sessions.length === 1 ? "" : "s"}`, "live");
  } catch {
    setLive(`Can’t reach the API at ${API_URL}. Retrying…`, "warn");
    if (!seen.size) empty.hidden = false;
  }
}

function render(sessions: Session[]): void {
  empty.hidden = sessions.length > 0;
  // newest first: walk backwards so prepends keep order
  for (const s of [...sessions].reverse()) {
    const id = s.sessionId ?? s.id ?? String(s.createdAt);
    const html = card(s);
    if (seen.get(id) === html) continue;
    const existing = feed.querySelector<HTMLElement>(`[data-id="${CSS.escape(id)}"]`);
    if (existing) {
      existing.querySelector(".card__body")!.innerHTML = html;
    } else {
      const li = document.createElement("li");
      li.className = "card is-new";
      li.dataset.id = id;
      li.innerHTML = `<div class="card__body">${html}</div>`;
      li.appendChild(rawToggle(id));
      feed.prepend(li);
      requestAnimationFrame(() => requestAnimationFrame(() => li.classList.remove("is-new")));
    }
    seen.set(id, html);
  }
}

function card(s: Session): string {
  const tasks = s.tasks ?? s.result?.tasks ?? [];
  const summary = s.summary ?? s.result?.summary;
  const when = s.createdAt ? new Date(s.createdAt) : null;
  const time = when ? when.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }) : "";
  const day = when ? when.toLocaleDateString([], { month: "short", day: "numeric" }) : "";
  const mode = s.mode === "clicks" ? "Interview" : "Interview + voice";
  const chips = Object.entries(s.profile ?? {})
    .filter(([, v]) => v)
    .map(([k, v]) => `<span class="chip"><span>${esc(k)}</span>${esc(v)}</span>`)
    .join("");
  const rows = tasks
    .map((t, i) => {
      const o = OUTCOME[t.outcome ?? ""] ?? { label: t.outcome ?? "—", cls: "" };
      const ease = typeof t.ease === "number" ? `<span class="ease" title="Ease, 1–7">${t.ease}<small>/7</small></span>` : `<span class="ease ease--none">–</span>`;
      return `<li><span class="task__n">${i + 1}</span><span class="task__p">${esc(t.prompt ?? t.taskId ?? `Task ${i + 1}`)}</span><span class="pill ${o.cls}">${o.label}</span>${ease}</li>`;
    })
    .join("");
  const processing = !tasks.length && !summary;

  return `
    <div class="card__head">
      <time>${time}<span>${day}</span></time>
      <span class="mode">${mode}</span>
      ${chips}
      ${processing ? `<span class="pill pending">Processing…</span>` : ""}
    </div>
    ${rows ? `<ol class="tasks-out">${rows}</ol>` : ""}
    ${summary ? `<p class="summary">${esc(summary)}</p>` : ""}`;
}

// ---------------------------------------------------------------- raw data (GET /v1/sessions/:id/raw)
interface Interaction {
  type: string;
  at: number;
  target?: string;
  path?: string;
}
interface Line {
  speaker: string;
  text: string;
  at: number;
}
interface Raw {
  interactions?: Interaction[];
  transcript?: Line[];
  [k: string]: unknown;
}

const secs = (ms: number) => `${(ms / 1000).toFixed(1)}s`;

function rawToggle(id: string): HTMLElement {
  const d = document.createElement("details");
  d.className = "raw";
  d.innerHTML = `<summary>Raw data</summary><div class="raw__body"><p class="raw__muted">Loading…</p></div>`;
  let loaded = false;
  d.addEventListener("toggle", async () => {
    if (!d.open || loaded) return;
    loaded = true;
    const body = d.querySelector<HTMLElement>(".raw__body")!;
    try {
      const res = await fetch(`${API_URL}/v1/sessions/${encodeURIComponent(id)}/raw`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const raw = (await res.json()) as Raw;
      body.innerHTML = rawHtml(raw);
      body.querySelector("[data-download]")?.addEventListener("click", () => download(id, raw));
    } catch (err) {
      loaded = false;
      body.innerHTML = `<p class="raw__muted">Couldn’t load raw data (${esc(String((err as Error).message ?? err))}). Close and open to retry.</p>`;
    }
  });
  return d;
}

function rawHtml(raw: Raw): string {
  const ix = raw.interactions ?? [];
  const tx = (raw.transcript ?? []).filter((l) => l.text);
  const rows = ix
    .map(
      (i) =>
        `<li><time>${secs(i.at)}</time><span class="raw__type raw__type--${esc(i.type)}">${esc(i.type)}</span><span class="raw__target">${esc(i.target ?? "")}</span><span class="raw__path">${esc(i.path ?? "")}</span></li>`,
    )
    .join("");
  const lines = tx
    .map((l) => `<li><time>${secs(l.at)}</time><b>${l.speaker === "agent" ? "Interviewer" : "User"}</b><span>${esc(l.text)}</span></li>`)
    .join("");
  return `
    <div class="raw__bar">
      <span>${ix.length} interaction${ix.length === 1 ? "" : "s"}${tx.length ? ` · ${tx.length} transcript line${tx.length === 1 ? "" : "s"}` : ""}</span>
      <button class="code__copy raw__dl" type="button" data-download>Download JSON</button>
    </div>
    ${rows ? `<ol class="raw__timeline">${rows}</ol>` : `<p class="raw__muted">No interactions recorded.</p>`}
    ${lines ? `<p class="raw__h">Transcript</p><ol class="raw__transcript">${lines}</ol>` : ""}`;
}

function download(id: string, raw: Raw): void {
  const url = URL.createObjectURL(new Blob([JSON.stringify(raw, null, 2)], { type: "application/json" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `bolo-session-${id}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function setLive(text: string, kind: "live" | "warn"): void {
  liveText.textContent = text;
  live.classList.toggle("is-live", kind === "live");
  live.classList.toggle("is-warn", kind === "warn");
}
