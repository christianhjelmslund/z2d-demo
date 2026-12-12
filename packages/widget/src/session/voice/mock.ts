// Offline voice provider: a scripted agent plus a scripted "user", so the whole
// session flow (interview → tasks → rating → wrap-up) runs with no network and
// no API key. Only timers; no audio is produced. Respects interview vs task mode:
// in task mode the agent never speaks unless say() is called.

import type { AgentMode, VoiceProvider, VoiceProviderEvents } from "./types";

export interface MockOptions {
  /** Multiplies every delay. 0.1 = ten times faster. Default 1. */
  speed?: number;
  /** User answers per interview segment before the agent advances. Default 2. */
  turnsPerSegment?: number;
  /** Whether the scripted user thinks aloud in task mode. Default true. */
  thinkAloud?: boolean;
  /** Make connect() fail with this message (for testing error paths). */
  failConnect?: string;
}

const FOLLOW_UPS = [
  "Interesting. What made you pick that one?",
  "Got it. And how often does that come up for you?",
  "Thanks. Anything that felt slower than you expected?",
];

const USER_ANSWERS = [
  "Mostly I use it to check my numbers once a week or so.",
  "Honestly I just clicked what looked closest to what I wanted.",
  "It's fine, but I sometimes have to look twice to find things.",
];

const THINK_ALOUD = [
  "Okay, so I'd probably start up here in the menu...",
  "Hmm, not sure if this is the right place.",
  "Let me try this button.",
];

const WORD_MS = 90;

export function createMockProvider(events: VoiceProviderEvents, opts: MockOptions = {}): VoiceProvider {
  const speed = opts.speed ?? 1;
  const turnsPerSegment = opts.turnsPerSegment ?? 2;
  const thinkAloud = opts.thinkAloud ?? true;

  let mode: AgentMode = "interview";
  let closed = false;
  let agentSpeaking = false;
  let userSpeaking = false;
  let answers = 0;
  let lineIx = 0;
  let utteranceToken = 0; // bumps on each new agent utterance so a stale one stops
  const timers = new Set<ReturnType<typeof setTimeout>>();

  const later = (ms: number, fn: () => void) => {
    const t = setTimeout(() => {
      timers.delete(t);
      if (!closed) fn();
    }, ms * speed);
    timers.add(t);
  };
  const clearAll = () => {
    timers.forEach(clearTimeout);
    timers.clear();
  };

  /** Emit text word by word, as partial transcripts, then final. */
  function stream(speaker: "agent" | "user", text: string, done: () => void) {
    const words = text.split(" ");
    let i = 0;
    const step = () => {
      i++;
      const partial = words.slice(0, i).join(" ");
      const final = i >= words.length;
      events.onTranscript(speaker, partial, final);
      if (final) done();
      else later(WORD_MS, step);
    };
    later(WORD_MS, step);
  }

  function agentSay(text: string, after?: () => void) {
    const token = ++utteranceToken;
    if (userSpeaking) {
      userSpeaking = false;
      events.onUserSpeech(false);
    }
    agentSpeaking = true;
    events.onAgentSpeaking(true);
    stream("agent", text, () => {
      if (token !== utteranceToken) return;
      agentSpeaking = false;
      events.onAgentSpeaking(false);
      after?.();
    });
  }

  function userSay(text: string, after?: () => void) {
    userSpeaking = true;
    events.onUserSpeech(true);
    stream("user", text, () => {
      userSpeaking = false;
      events.onUserSpeech(false);
      after?.();
    });
  }

  // Interview loop: agent line → user answers → follow-up … → advance.
  function afterAgentLine() {
    if (mode !== "interview") return;
    later(1200, () => {
      if (mode !== "interview") return;
      userSay(USER_ANSWERS[lineIx++ % USER_ANSWERS.length], () => {
        answers++;
        if (mode !== "interview") return;
        later(700, () => {
          if (mode !== "interview") return;
          if (answers >= turnsPerSegment) {
            agentSay("Thanks, that's helpful.", () => events.onAgentAction("advance"));
          } else {
            agentSay(FOLLOW_UPS[lineIx % FOLLOW_UPS.length], afterAgentLine);
          }
        });
      });
    });
  }

  function startThinkAloud() {
    if (!thinkAloud) return;
    THINK_ALOUD.forEach((line, i) => {
      later(4000 + i * 6000, () => {
        if (mode === "task" && !agentSpeaking) userSay(line);
      });
    });
  }

  return {
    name: "mock",
    async connect() {
      if (opts.failConnect) throw new Error(opts.failConnect);
      await new Promise<void>((resolve) => later(500, resolve));
    },
    setMode(next) {
      if (next === mode) return;
      mode = next;
      clearAll();
      if (userSpeaking) {
        userSpeaking = false;
        events.onUserSpeech(false);
      }
      if (agentSpeaking) {
        agentSpeaking = false;
        utteranceToken++;
        events.onAgentSpeaking(false);
      }
      if (mode === "task") startThinkAloud();
    },
    say(_instructions, script) {
      if (closed) return;
      clearAll();
      answers = 0;
      agentSay(script ?? "…", mode === "interview" ? afterAgentLine : undefined);
    },
    addContext() {
      /* the mock has no model to inform */
    },
    agentLevel() {
      return agentSpeaking ? 0.35 + 0.3 * Math.abs(Math.sin(Date.now() / 90)) : 0;
    },
    userLevel() {
      return userSpeaking ? 0.3 + 0.3 * Math.abs(Math.sin(Date.now() / 110)) : 0;
    },
    close() {
      if (closed) return;
      closed = true;
      clearAll();
    },
  };
}
