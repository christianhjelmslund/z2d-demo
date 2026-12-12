// Results page: results.html?project=<id>. Polls GET /v1/projects/:id/sessions every 3 s
// and renders sessions newest first; new ones animate in.
//
// Tolerant to two shapes: the session list item may carry `tasks` and `summary`
// directly (Worker API), or nested under `result` once processed. Before a result
// exists the card shows "Processing…".

import "./styles.css";

const API_URL: string = import.meta.env.VITE_Z2D_API_URL || "http://localhost:3003";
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
      existing.innerHTML = html;
    } else {
      const li = document.createElement("li");
      li.className = "card is-new";
      li.dataset.id = id;
      li.innerHTML = html;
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
  const mode = s.mode === "clicks" ? "Clicks only" : "Voice + clicks";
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

function setLive(text: string, kind: "live" | "warn"): void {
  liveText.textContent = text;
  live.classList.toggle("is-live", kind === "live");
  live.classList.toggle("is-warn", kind === "warn");
}
