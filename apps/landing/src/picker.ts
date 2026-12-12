// "Try it out": the snippet generator.
// Form → POST /v1/projects → the exact <script> snippet (docs/snippet.md) + a live
// preview: the real widget is mounted on this page with the same attributes.

import { onAccent } from "@z2d/design-system";

import { API_URL, WIDGET_URL } from "./urls";
const SWATCHES = ["#5e5ce6", "#0a84ff", "#1f9d55", "#ff5a36", "#e8467c", "#1d1d1f"];
const MAX_TASKS = 3;

type Z2D = ((cmd: string, arg?: unknown) => unknown) & { loaded?: boolean };
type Win = Window & { z2d?: Z2D };
const win = window as Win;

interface Study {
  feature: string;
  mode: "voice" | "clicks";
  ask: string[];
  reward?: string;
  color: string;
  tasks: { prompt: string }[];
  notifyUrl?: string;
}

const $ = <T extends Element>(sel: string) => document.querySelector<T>(sel);
const esc = (s: string) => s.replace(/[&"<>]/g, (c) => ({ "&": "&amp;", '"': "&quot;", "<": "&lt;", ">": "&gt;" })[c]!);

export function mountTry(): void {
  const form = $<HTMLFormElement>("[data-gen]");
  const tasks = $<HTMLOListElement>("[data-tasks]");
  const addTask = $<HTMLButtonElement>("[data-add-task]");
  const out = $<HTMLElement>("[data-snippet]");
  const copy = $<HTMLButtonElement>("[data-copy]");
  const note = $<HTMLElement>("[data-note]");
  const open = $<HTMLButtonElement>("[data-open]");
  const submit = $<HTMLButtonElement>("[data-generate]");
  const results = $<HTMLAnchorElement>("[data-results]");
  if (!form || !tasks || !out) return;

  let color = SWATCHES[0];

  // ---- reward: three types, each with a generous default the visitor can edit
  const REWARD_DEFAULTS: Record<string, string> = {
    cash: "$50",
    subscription: "1 month of Pro free",
    credits: "500 credits",
  };
  const rewardInput = form.querySelector<HTMLInputElement>("[name=reward]");
  form.querySelectorAll<HTMLInputElement>("[name=rewardType]").forEach((r) =>
    r.addEventListener("change", () => {
      if (!rewardInput) return;
      rewardInput.hidden = r.value === "none";
      if (r.value !== "none") {
        rewardInput.value = REWARD_DEFAULTS[r.value];
        rewardInput.select();
      }
    }),
  );
  let snippet = "";

  // ---- tasks: 1–3 text rows
  const addRow = (value = "") => {
    const li = document.createElement("li");
    li.innerHTML = `<input name="task" type="text" placeholder="Export last month’s report as a CSV" aria-label="Task" value="${esc(value)}">`;
    if (tasks.children.length > 0) {
      const rm = document.createElement("button");
      rm.type = "button";
      rm.className = "tasks__rm";
      rm.setAttribute("aria-label", "Remove task");
      rm.textContent = "×";
      rm.onclick = () => {
        li.remove();
        syncAdd();
      };
      li.appendChild(rm);
    }
    tasks.appendChild(li);
    syncAdd();
  };
  const syncAdd = () => {
    if (addTask) addTask.hidden = tasks.children.length >= MAX_TASKS;
  };
  addRow();
  addTask?.addEventListener("click", () => {
    addRow();
    tasks.querySelector<HTMLInputElement>("li:last-child input")?.focus();
  });

  // ---- colour swatches + custom
  const group = $<HTMLElement>("[data-swatches]");
  const buttons = SWATCHES.map((c) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "swatch";
    b.setAttribute("role", "radio");
    b.setAttribute("aria-label", c);
    b.style.setProperty("--c", c);
    b.onclick = () => select(c);
    group?.appendChild(b);
    return b;
  });
  const custom = document.createElement("label");
  custom.className = "swatch swatch--custom";
  custom.title = "Custom colour";
  custom.innerHTML = `<input type="color" value="${color}" aria-label="Custom colour">`;
  custom.querySelector("input")!.addEventListener("input", (e) => select((e.target as HTMLInputElement).value));
  group?.appendChild(custom);
  function select(c: string) {
    color = c;
    buttons.forEach((b, i) => b.setAttribute("aria-checked", String(SWATCHES[i] === c)));
    custom.setAttribute("aria-checked", String(!SWATCHES.includes(c)));
    document.documentElement.style.setProperty("--z2d-accent", c);
    document.documentElement.style.setProperty("--z2d-w-on-accent", onAccent(c));
    if (win.z2d?.loaded) win.z2d("theme", { color: c });
  }
  select(color);

  // ---- generate
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const data = new FormData(form);
    const feature = String(data.get("feature") ?? "").trim();
    const taskList = data.getAll("task").map((t) => String(t).trim()).filter(Boolean);
    const featureInput = form.querySelector<HTMLInputElement>("[name=feature]")!;
    if (!feature) return void featureInput.focus();
    if (!taskList.length) return void tasks.querySelector("input")?.focus();

    let reward = data.get("rewardType") === "none" ? "" : String(data.get("reward") ?? "").trim();
    // A bare number ("50") would read "Get 50": give it the unit of the chosen type.
    if (/^\d+([.,]\d+)?$/.test(reward)) {
      reward = data.get("rewardType") === "credits" ? `${reward} credits` : "$" + reward;
      if (rewardInput) rewardInput.value = reward;
    }
    const notifyUrl = String(data.get("notifyUrl") ?? "").trim();
    const notifyInput = form.querySelector<HTMLInputElement>("[name=notifyUrl]");
    if (notifyUrl && !/^https?:\/\//.test(notifyUrl)) return void notifyInput?.focus();
    const study: Study = {
      feature,
      mode: data.get("mode") === "clicks" ? "clicks" : "voice",
      ask: data.getAll("ask").map(String),
      ...(reward ? { reward } : {}),
      color,
      tasks: taskList.map((prompt) => ({ prompt })),
      ...(notifyUrl ? { notifyUrl } : {}),
    };

    if (submit) submit.disabled = true;
    let projectId = "demo";
    let api: string | null = API_URL;
    try {
      const res = await fetch(`${API_URL}/v1/projects`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(study),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      projectId = ((await res.json()) as { projectId: string }).projectId;
      setNote("Project created. This is your snippet; the invite is live on this page.");
    } catch {
      api = null;
      setNote("Couldn’t reach the Bolo API, so this is a demo snippet. The preview runs a scripted session.");
    } finally {
      if (submit) submit.disabled = false;
    }

    const attrs: [string, string][] = [
      ["data-project", projectId],
      ["data-mode", study.mode],
      ...(study.ask.length ? [["data-ask", study.ask.join(",")] as [string, string]] : []),
      ["data-color", study.color],
      ["data-feature", study.feature],
      ...(study.reward ? [["data-reward", study.reward] as [string, string]] : []),
      ...(api ? [["data-api", api] as [string, string]] : []),
    ];
    snippet = `<script src="${WIDGET_URL}" async\n${attrs.map(([k, v]) => `  ${k}="${v.replace(/"/g, "&quot;")}"`).join("\n")}></script>`;
    out.innerHTML = highlight(snippet);
    if (copy) copy.disabled = false;
    if (open) open.hidden = false;
    if (results) {
      results.href = `results.html?project=${encodeURIComponent(projectId)}`;
      results.hidden = false;
    }

    // Live preview: the visitor's own widget, mounted with the same attributes.
    mountWidget(attrs, !api);
  });

  copy?.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(snippet);
      copy.textContent = "Copied";
    } catch {
      copy.textContent = "Press ⌘C";
    }
    setTimeout(() => (copy.textContent = "Copy"), 1600);
  });
  open?.addEventListener("click", () => win.z2d?.("show", { force: true }));

  function setNote(t: string) {
    if (note) note.textContent = t;
  }
}

function mountWidget(attrs: [string, string][], demo: boolean): void {
  // Tear down any previous preview so the new attributes take effect.
  try {
    win.z2d?.("hide");
  } catch {
    /* ignore */
  }
  document.getElementById("z2d-root")?.remove();
  document.querySelectorAll("script[data-z2d-preview]").forEach((s) => s.remove());
  delete win.z2d;

  const s = document.createElement("script");
  s.src = WIDGET_URL;
  s.async = true;
  s.dataset.z2dPreview = "";
  for (const [k, v] of attrs) s.setAttribute(k, v);
  // Preview-only extras (not in the customer snippet): show quickly, never snooze.
  s.setAttribute("data-delay", "300");
  s.setAttribute("data-demo", "");
  if (demo) s.setAttribute("data-engine", "fake");
  document.body.appendChild(s);
}

function highlight(code: string): string {
  return esc(code)
    .replace(/(&lt;\/?script)/g, '<span class="t-tag">$1</span>')
    .replace(/(&gt;)/g, '<span class="t-tag">$1</span>')
    .replace(/ ([a-z-]+)=(&quot;.*?&quot;)/g, ' <span class="t-attr">$1</span>=<span class="t-str">$2</span>');
}
