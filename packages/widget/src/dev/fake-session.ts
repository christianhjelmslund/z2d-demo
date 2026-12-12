// Scripted stand-in for the session engine: no mic, no network, no AI.
// Implements the real contract so the UI is clickable end to end and the
// engine can be swapped in without UI changes.

import type { CreateSession, SessionConfig, SessionEvents, SessionPhase, StudyTask } from "../session/contract";

export const DEMO_TASKS: StudyTask[] = [
  { id: "explore", prompt: "Take a look around this page. What do you think it lets you do?" },
  { id: "goal", prompt: "Try to do the thing you came here to do today, and think out loud as you go." },
];

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export const createFakeSession: CreateSession = (config: SessionConfig, ev: SessionEvents) => {
  const tasks = config.tasks.length ? config.tasks : DEMO_TASKS;
  const t0 = Date.now();
  let alive = true;
  let phase: SessionPhase = "idle";
  let speaking: "agent" | "user" | null = null;
  let taskIndex = -1;

  const setPhase = (p: SessionPhase) => {
    if (!alive) return;
    phase = p;
    ev.onPhase(p);
  };

  // ~30 Hz levels: syllable-ish noise while someone speaks, a hush otherwise.
  const levels = setInterval(() => {
    if (!alive) return;
    const t = Date.now() / 1000;
    const voice = () => Math.max(0, 0.35 + 0.35 * Math.sin(t * 13) * Math.sin(t * 3.1) + Math.random() * 0.3);
    ev.onLevels({
      agent: speaking === "agent" ? Math.min(1, voice()) : 0,
      user: speaking === "user" ? Math.min(1, voice() * 0.8) : phase === "task" ? Math.random() * 0.05 : 0,
    });
  }, 33);

  async function say(text: string) {
    if (!alive) return;
    speaking = "agent";
    const words = text.split(" ");
    let shown = "";
    for (const w of words) {
      if (!alive) return;
      shown += (shown ? " " : "") + w;
      ev.onTranscript({ speaker: "agent", text: shown, at: Date.now() - t0, final: false });
      await sleep(170 + Math.random() * 90);
    }
    ev.onTranscript({ speaker: "agent", text, at: Date.now() - t0, final: true });
    speaking = null;
    await sleep(350);
  }

  async function userTalks(ms: number, text: string) {
    if (!alive) return;
    speaking = "user";
    await sleep(ms);
    speaking = null;
    ev.onTranscript({ speaker: "user", text, at: Date.now() - t0, final: true });
    await sleep(300);
  }

  async function nextTask() {
    taskIndex++;
    if (taskIndex >= tasks.length) {
      setPhase("interview");
      await say("That's everything. Thank you so much, this really helps us.");
      setPhase("wrap-up");
      return;
    }
    setPhase("interview");
    await say(taskIndex === 0 ? "Here's your first task. Take your time." : "Great. Next one.");
    if (!alive) return;
    ev.onTask(tasks[taskIndex], taskIndex, tasks.length);
    setPhase("task");
  }

  return {
    async start() {
      if (config.mode !== "clicks") {
        setPhase("requesting-mic");
        await sleep(900);
      }
      setPhase("connecting");
      await sleep(1100);
      setPhase("interview");
      await say("Hi! Thanks for helping out. I'm going to ask a few questions, and there's no wrong answer.");
      await say("To start: what brought you to this page today?");
      await userTalks(2600, "I was looking for something.");
      await say("Got it, thanks.");
      await nextTask();
    },
    completeTask() {
      if (phase !== "task") return;
      ev.onTask(null, taskIndex, tasks.length);
      setPhase("rating");
    },
    stuck() {
      if (phase !== "task") return;
      void (async () => {
        await say("No problem. What were you expecting to find?");
        await userTalks(1800, "I'm not sure where to go next.");
        await say("That's really useful. Let's move on.");
        if (phase !== "task") return;
        ev.onTask(null, taskIndex, tasks.length);
        setPhase("rating");
      })();
    },
    rate(score: number) {
      if (phase !== "rating") return;
      void (async () => {
        setPhase("interview");
        await say(score >= 5 ? "Nice, glad that felt easy." : "Thanks, that's good to know.");
        await nextTask();
      })();
    },
    end() {
      if (!alive) return;
      setPhase("ended");
      alive = false;
      clearInterval(levels);
    },
  };
};
