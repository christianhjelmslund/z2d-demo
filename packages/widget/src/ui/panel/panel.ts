// Session panel: renders SessionEvents, forwards user intent to the Session.
// One persistent DOM (the orb never re-mounts); phases swap the "stage" below it.

import type { CreateSession, Session, SessionPhase, StudyTask } from "../../session/contract";
import type { UiHost } from "../types";
import { PANEL_CSS } from "./styles";
import { panelIcons } from "./icons";
import { ORB_SESSION_CSS } from "../orb";
import { sessionTokenCss } from "../tokens";

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const clock = (ms: number) => {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};
const reduced = () => {
  try {
    return matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
};

export function ensurePanelStyles(host: UiHost): void {
  if (host.shadow.querySelector("style[data-panel]")) return;
  const st = document.createElement("style");
  st.dataset.panel = "";
  st.textContent = sessionTokenCss() + ORB_SESSION_CSS + PANEL_CSS;
  host.shadow.appendChild(st);
}

export function mountPanel(host: UiHost, createSession: CreateSession, tasks: StudyTask[]): { end(): void } {
  const icons = { ...host.icons, ...panelIcons };
  ensurePanelStyles(host);

  const orb = host.createOrb("lg", "thinking");
  let phase: SessionPhase = "connecting";
  let task: { task: StudyTask; index: number; total: number } | null = null;
  let startedAt = 0;
  let ended = false;

  const view = host.swap((v) => {
    v.innerHTML = `
      <div class="panel" data-phase="connecting" data-mode="${host.config.mode}">
        <div class="p-head">
          <span class="live"><i class="rec"></i><span>${host.config.mode === "clicks" ? "Recording clicks" : "Recording"}</span><span class="timer">0:00</span></span>
          <span class="spacer"></span>
          <button class="icon-btn" type="button" data-act="min" aria-label="Minimise">${icons.chevronDown}</button>
          <button class="btn btn-end" type="button" data-act="end">End</button>
        </div>
        <div class="hero"><span class="orb-slot"></span><p class="caption">Getting ready…</p></div>
        <p class="meta hint">${icons.wave} Just talk, I'm listening</p>
        <div class="stage"></div>
      </div>`;
    v.querySelector(".orb-slot")!.replaceWith(orb.el);
  }, { focus: false });

  const panel = view.querySelector<HTMLElement>(".panel")!;
  const caption = view.querySelector<HTMLElement>(".caption")!;
  const stage = view.querySelector<HTMLElement>(".stage")!;
  const hero = view.querySelector<HTMLElement>(".hero")!;
  const timer = view.querySelector<HTMLElement>(".timer")!;
  const card = view.parentElement!;

  /** Change layout with the card height animating from old to new. */
  const morph = (fn: () => void) => {
    const from = card.getBoundingClientRect().height;
    fn();
    const to = card.getBoundingClientRect().height;
    if (!reduced() && !host.minimized && Math.abs(to - from) > 1) {
      card.animate([{ height: `${from}px` }, { height: `${to}px` }], { duration: host.motion.slow, easing: host.motion.easeOut });
    }
  };

  const setStage = (html: string, focus = true) => {
    morph(() => {
      stage.innerHTML = html;
      stage.classList.remove("enter");
      void stage.offsetWidth;
      if (html) stage.classList.add("enter");
    });
    if (focus && !host.minimized) stage.querySelector<HTMLElement>("[data-autofocus]")?.focus({ preventScroll: true });
  };

  const tick = window.setInterval(() => {
    if (!startedAt) return;
    const t = clock(Date.now() - startedAt);
    timer.textContent = t;
    host.setBubbleBadge(`<i class="rec"></i>${t}`);
  }, 1000);

  const finish = (completed: boolean) => {
    if (ended) return;
    ended = true;
    clearInterval(tick);
    try {
      session.end();
    } catch {
      /* engine already gone */
    }
    host.finish({ completed });
  };

  const sparkle = () => {
    if (reduced()) return;
    for (let i = 0; i < 14; i++) {
      const s = document.createElement("i");
      s.className = "spark";
      const a = (i / 14) * Math.PI * 2 + Math.random() * 0.4;
      const d = 60 + Math.random() * 50;
      s.style.cssText = `--dx:${Math.cos(a) * d}px;--dy:${Math.sin(a) * d * 0.7}px;--r:${Math.random() * 360}deg;animation-delay:${Math.random() * 120}ms`;
      hero.appendChild(s);
      setTimeout(() => s.remove(), 1200);
    }
  };

  // Placeholder task card while the study loads; actions stay disabled until the task arrives.
  const skeleton = `
    <div class="task" aria-busy="true">
      <span class="eyebrow">Getting your task…</span>
      <i class="bone"></i><i class="bone bone-short"></i>
    </div>
    <div class="row actions">
      <button class="btn btn-ghost" type="button" disabled>${icons.help} I'm stuck</button>
      <button class="btn btn-primary" type="button" disabled>${icons.check} Complete</button>
    </div>`;

  const renderPhase = (p: SessionPhase, detail?: { message?: string }) => {
    phase = p;
    // Start the clock when the session really runs (clicks mode can go straight to a task).
    if (!startedAt && (p === "interview" || p === "task" || p === "rating")) {
      startedAt = Date.now();
      timer.textContent = clock(0);
    }
    morph(() => (panel.dataset.phase = p));
    switch (p) {
      case "requesting-mic":
        orb.setMood("listening");
        caption.textContent = "Allow your microphone";
        setStage(`<p class="body center">Click <strong>Allow</strong> in your browser's prompt so I can hear you.</p>`, false);
        break;
      case "mic-denied":
        orb.setMood("idle");
        caption.textContent = "I can't hear you";
        setStage(`
          <p class="body center">Microphone access is blocked. Allow it from the icon in your address bar, then try again.</p>
          <div class="row actions"><button class="btn btn-ghost" type="button" data-act="close">Close</button><button class="btn btn-primary" type="button" data-act="retry" data-autofocus>${icons.mic} Try again</button></div>`);
        host.announce("Microphone access is blocked.");
        break;
      case "connecting":
        orb.setMood("thinking");
        if (host.config.mode === "clicks") {
          // Clicks mode goes straight to a task: hold its place while the study loads.
          caption.textContent = "One moment…";
          setStage(skeleton, false);
        } else {
          caption.textContent = "Connecting…";
          setStage("", false);
        }
        break;
      case "interview":
        orb.setMood("speaking");
        setStage("", false);
        break;
      case "task": {
        orb.setMood("idle");
        caption.dataset.who = "agent";
        caption.textContent = host.config.mode === "clicks" ? "Your turn. Press Complete when you're done, or I'm stuck." : "Your turn. I'll stay quiet while you try.";
        const t = task;
        if (!t) {
          setStage(skeleton, false);
          break;
        }
        const dots = Array.from({ length: t.total }, (_, i) => `<i ${i <= t.index ? "data-on" : ""}></i>`).join("");
        setStage(`
          <div class="task" role="group" aria-labelledby="z2d-task">
            <div class="row between"><span class="eyebrow">Task ${t.index + 1} of ${t.total}</span><span class="dots" aria-hidden="true">${dots}</span></div>
            <p class="task-text" id="z2d-task">${esc(t.task.prompt)}</p>
          </div>
          <div class="row actions">
            <button class="btn btn-ghost" type="button" data-act="stuck">${icons.help} I'm stuck</button>
            <button class="btn btn-primary" type="button" data-act="complete" data-autofocus>${icons.check} Complete</button>
          </div>`);
        host.announce(`Task ${t.index + 1} of ${t.total}: ${t.task.prompt}`);
        break;
      }
      case "rating": {
        orb.setMood("idle");
        caption.textContent = "One quick question";
        const chips = Array.from({ length: 7 }, (_, i) => {
          const n = i + 1;
          const label = n === 1 ? ", very hard" : n === 7 ? ", very easy" : "";
          return `<button class="chip" type="button" data-score="${n}" aria-pressed="false" aria-label="${n}${label}" ${n === 4 ? "data-autofocus" : ""}>${n}</button>`;
        }).join("");
        setStage(`
          <p class="title" id="z2d-rate">How easy was that?</p>
          <div class="scale" role="group" aria-labelledby="z2d-rate">${chips}</div>
          <div class="scale-ends" aria-hidden="true"><span>Very hard</span><span>Very easy</span></div>`);
        host.announce("How easy was that task? Rate from 1, very hard, to 7, very easy.");
        break;
      }
      case "wrap-up": {
        orb.setMood("happy");
        clearInterval(tick);
        const r = host.config.reward;
        setStage(`
          <div class="thanks">
            <p class="title">Thank you!</p>
            <p class="body">${r ? "You've earned this. It's on its way." : "Your feedback goes straight to the team."}</p>
            ${r ? `<span class="reward">${icons.sparkle}${esc(r)}</span>` : ""}
          </div>
          <div class="row actions"><button class="btn btn-primary" type="button" data-act="done" data-autofocus>Done</button></div>`);
        sparkle();
        host.announce(`Thank you!${r ? ` ${r} is on its way.` : ""}`);
        break;
      }
      case "error":
        orb.setMood("idle");
        caption.textContent = "Something went wrong";
        setStage(`
          <p class="body center">${esc(detail?.message ?? "We lost the connection. Sorry about that.")}</p>
          <div class="row actions"><button class="btn btn-soft btn-block" type="button" data-act="close" data-autofocus>Close</button></div>`);
        host.announce("Something went wrong.");
        break;
      case "ended":
        finish(true);
        break;
      default:
        break;
    }
  };

  const session: Session = createSession(
    { projectId: host.config.projectId, tasks, reward: host.config.reward, mode: host.config.mode, profile: host.profile },
    {
      onPhase: (p, detail) => {
        try {
          if (!ended) renderPhase(p, detail);
        } catch (err) {
          console.warn("[z2d] panel", err);
        }
      },
      onLevels: ({ agent, user }) => {
        if (ended) return;
        (host.minimized ? host.bubbleOrb : orb).setLevels(agent, user);
      },
      onTranscript: (e) => {
        if (ended) return;
        if (phase === "task" && e.speaker === "user") return; // the task stays the focus
        caption.dataset.who = e.speaker;
        caption.textContent = e.speaker === "agent" ? e.text : "…";
        if (e.speaker === "agent" && phase !== "task") orb.setMood("speaking");
      },
      onTask: (t, index, total) => {
        task = t ? { task: t, index, total } : null;
        if (t && phase === "task" && !ended) renderPhase("task"); // task arrived after the phase
      },
    },
  );

  view.addEventListener("click", (e) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>("[data-act],[data-score]");
    if (!el) return;
    const act = el.dataset.act;
    try {
      if (el.dataset.score) {
        el.setAttribute("aria-pressed", "true");
        stage.querySelectorAll<HTMLButtonElement>(".chip").forEach((c) => (c.disabled = true));
        setTimeout(() => session.rate(Number(el.dataset.score)), 260);
      } else if (act === "min") host.minimize();
      else if (act === "end") finish(phase === "wrap-up");
      else if (act === "done") finish(true);
      else if (act === "close") finish(false);
      else if (act === "retry") void session.start();
      else if (act === "complete") {
        orb.setMood("happy");
        session.completeTask();
      } else if (act === "stuck") {
        el.setAttribute("disabled", "");
        session.stuck();
      }
    } catch (err) {
      console.warn("[z2d] panel", err);
    }
  });

  session.start().catch((err) => {
    console.warn("[z2d] session", err);
    if (!ended) renderPhase("error", { message: "We couldn't start the conversation. Please try again later." });
  });

  return { end: () => finish(false) };
}
