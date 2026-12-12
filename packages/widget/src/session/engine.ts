// The session state machine. Owns the flow
//   idle → requesting-mic → connecting → interview (intro)
//        → [task → rating → interview (debrief)] per task → wrap-up → ended
// and everything that has to be released at the end (mic, voice connection,
// listeners, timers). All I/O comes in through EngineDeps so tests can run it
// with the mock provider and fake timers.

import type { Session, SessionConfig, SessionEvents, SessionPhase, TranscriptEntry } from "./contract";
import type { InteractionLog, InteractionOptions, Signal } from "./interactions";
import type { LevelMeter } from "./mic";
import { MicDeniedError } from "./mic";
import * as prompts from "./prompts";
import type { SessionResult, TaskOutcome, TaskResult } from "./result";
import type { VoiceRecorder } from "./recorder";
import type { StartedSession } from "./api";
import type { VoiceProvider, VoiceProviderEvents, VoiceToken } from "./voice/types";

export interface Timing {
  /** Quiet time in a task before the agent nudges. */
  silenceNudgeMs: number;
  /** Min time between two nudges. */
  nudgeGapMs: number;
  maxNudgesPerTask: number;
  /** An interview part ends after this even if the agent never calls advance. */
  segmentMaxMs: number;
  /** Max wait for the agent to finish its sentence before moving on. */
  finishSpeakingMaxMs: number;
  levelsIntervalMs: number;
}

export const DEFAULT_TIMING: Timing = {
  silenceNudgeMs: 25_000,
  nudgeGapMs: 30_000,
  maxNudgesPerTask: 2,
  segmentMaxMs: 120_000,
  finishSpeakingMaxMs: 10_000,
  levelsIntervalMs: 33,
};

export interface EngineDeps {
  /** Picks the provider; `token` is what the API returned (absent when offline). */
  provider(events: VoiceProviderEvents, token?: VoiceToken): VoiceProvider;
  acquireMic(): Promise<MediaStream>;
  releaseMic(stream: MediaStream): void;
  meter?(stream: MediaStream): LevelMeter;
  /** Starts the remote session (token). Omit to run without a backend. */
  startRemote?(config: SessionConfig): Promise<StartedSession>;
  /** The project's current study from the API; on failure the UI's config is used. */
  loadStudy?(): Promise<Partial<Pick<SessionConfig, "studyId" | "tasks" | "reward">> | null>;
  interactions?(opts: InteractionOptions): InteractionLog;
  recorder?(stream: MediaStream): VoiceRecorder;
  /** Called once at the end with what was collected. */
  onResult?(result: SessionResult, audio: Blob | null): void | Promise<void>;
  timing?: Partial<Timing>;
  /** Fails start() with this message before asking for the mic (e.g. unconfigured provider). */
  configError?: string;
}

const WIDGET_ROOT = "#z2d-root";

/** Options the widget may pass (optional in the contract): clicks mode has no voice at all. */
type EngineConfig = SessionConfig & { mode?: "voice" | "clicks"; profile?: Record<string, string> };

/** Stand-in for a voice agent in clicks mode: says nothing, hears nothing. */
const SILENT: VoiceProvider = {
  name: "none",
  connect: async () => {},
  setMode() {},
  say() {},
  addContext() {},
  agentLevel: () => 0,
  close() {},
};

export function createEngine(initialConfig: SessionConfig, events: SessionEvents, deps: EngineDeps): Session {
  let config: EngineConfig = initialConfig;
  const clicksOnly = config.mode === "clicks";
  const timing: Timing = { ...DEFAULT_TIMING, ...deps.timing };
  let tasks = config.tasks;

  let phase: SessionPhase = "idle";
  let ended = false;
  let finished = false;
  let startedAt = 0;
  let sessionId = `local-${Math.random().toString(36).slice(2, 10)}`;
  let mic: MediaStream | null = null;
  let meter: LevelMeter | null = null;
  let provider: VoiceProvider | null = null;
  let log: InteractionLog | null = null;
  let recorder: VoiceRecorder | null = null;
  let resultSent = false;

  const transcript: TranscriptEntry[] = [];
  const signals: Signal[] = [];
  const results: TaskResult[] = [];

  // Where we are in the flow.
  type Segment = { kind: "intro" } | { kind: "debrief"; taskIx: number } | null;
  let segment: Segment = null;
  let taskIx = -1;
  let taskStartedAt = 0;
  let pendingOutcome: TaskOutcome | null = null;

  // Activity bookkeeping for nudges.
  let agentSpeaking = false;
  let userSpeaking = false;
  let lastHeard = 0;
  let lastNudge = -Infinity;
  let nudges = 0;

  const timers = new Set<ReturnType<typeof setTimeout>>();
  let levelsTimer: ReturnType<typeof setInterval> | undefined;
  let watchTimer: ReturnType<typeof setInterval> | undefined;
  let segmentTimer: ReturnType<typeof setTimeout> | undefined;
  let afterSpeech: (() => void) | null = null;

  const now = () => (startedAt ? Date.now() - startedAt : 0);
  const later = (ms: number, fn: () => void) => {
    const t = setTimeout(() => {
      timers.delete(t);
      if (!ended) fn();
    }, ms);
    timers.add(t);
    return t;
  };

  function setPhase(next: SessionPhase, message?: string) {
    phase = next;
    safe(() => events.onPhase(next, message ? { message } : undefined));
  }

  function safe(fn: () => void) {
    try {
      fn();
    } catch (err) {
      console.warn("[z2d] session event handler threw", err);
    }
  }

  // --- provider events -------------------------------------------------------

  const providerEvents = {
    onTranscript(speaker: "agent" | "user", text: string, final: boolean) {
      if (ended) return;
      const entry: TranscriptEntry = { speaker, text, at: now(), final };
      if (final) transcript.push(entry);
      if (speaker === "user") lastHeard = now();
      safe(() => events.onTranscript(entry));
    },
    onUserSpeech(speaking: boolean) {
      userSpeaking = speaking;
      lastHeard = now();
    },
    onAgentSpeaking(speaking: boolean) {
      agentSpeaking = speaking;
      lastHeard = now();
      if (!speaking && afterSpeech) {
        const fn = afterSpeech;
        afterSpeech = null;
        fn();
      }
    },
    onAgentAction(action: "advance") {
      if (action === "advance" && phase === "interview") endSegment();
    },
    onError(message: string) {
      fail(message);
    },
  };

  /** Run fn once the agent has finished its current sentence (bounded wait). */
  function whenAgentQuiet(fn: () => void) {
    if (!agentSpeaking) return fn();
    let done = false;
    const once = () => {
      if (done || ended) return;
      done = true;
      fn();
    };
    afterSpeech = once;
    later(timing.finishSpeakingMaxMs, once);
  }

  // --- flow ------------------------------------------------------------------

  async function start(): Promise<void> {
    if (ended || (phase !== "idle" && phase !== "mic-denied")) return;
    if (deps.configError) return fail(deps.configError);

    if (!clicksOnly) setPhase("requesting-mic");
    try {
      if (!clicksOnly) mic = await deps.acquireMic();
    } catch (err) {
      if (ended) return;
      setPhase("mic-denied", err instanceof MicDeniedError ? err.message : "Couldn't start the microphone.");
      return;
    }
    if (ended) return releaseMic();

    setPhase("connecting");
    startedAt = Date.now();
    try {
      // No backend reachable: keep going offline (mock voice, result only logged).
      const study = deps.loadStudy
        ? await deps.loadStudy().catch((err) => {
            console.warn("[z2d] study config unavailable, using the widget's:", err?.message ?? err);
            return null;
          })
        : null;
      if (ended) return;
      if (study?.tasks?.length) {
        config = { ...config, ...study, tasks: study.tasks };
        tasks = config.tasks;
      }
      const remote = deps.startRemote
        ? await deps.startRemote(config).catch((err) => {
            console.warn("[z2d] API unreachable, running offline:", err?.message ?? err);
            return null;
          })
        : null;
      if (ended) return;
      if (remote) sessionId = remote.sessionId;
      if (clicksOnly) {
        provider = SILENT;
      } else {
        provider = deps.provider(providerEvents, remote?.voice);
        await provider.connect({ mic: mic!, briefing: prompts.briefing(config), token: remote?.voice });
      }
    } catch (err) {
      return fail(err instanceof Error ? err.message : "Couldn't connect to the interviewer.");
    }
    if (ended) return;

    log = deps.interactions?.({ onSignal, ignoreSelector: WIDGET_ROOT }) ?? null;
    lastHeard = now();
    if (clicksOnly) {
      // No interviewer: straight into the tasks.
      return tasks.length ? startTask(0) : wrapUp();
    }
    meter = deps.meter?.(mic!) ?? null;
    recorder = deps.recorder?.(mic!) ?? null;
    levelsTimer = setInterval(emitLevels, timing.levelsIntervalMs);
    beginSegment({ kind: "intro" }, prompts.intro(config));
  }

  function emitLevels() {
    if (ended || !provider) return;
    const user = Math.max(meter?.level() ?? 0, provider.userLevel?.() ?? 0);
    const agent = provider.agentLevel();
    safe(() => events.onLevels({ agent, user }));
  }

  function beginSegment(seg: NonNullable<Segment>, line: prompts.Line) {
    segment = seg;
    setPhase("interview");
    provider!.setMode("interview");
    provider!.say(line.instructions, line.script);
    clearTimeout(segmentTimer);
    segmentTimer = later(timing.segmentMaxMs, endSegment);
  }

  /** The current interview part is over: go to the next task, or say goodbye. */
  function endSegment() {
    if (phase !== "interview" || !segment) return;
    clearTimeout(segmentTimer);
    const seg = segment;
    segment = null;
    const next = seg.kind === "intro" ? 0 : seg.taskIx + 1;
    // Stop auto-replies now, so the agent doesn't answer while we wait for it to finish.
    provider!.setMode("task");
    whenAgentQuiet(() => (next < tasks.length ? startTask(next) : wrapUp()));
  }

  function startTask(i: number) {
    taskIx = i;
    taskStartedAt = now();
    nudges = 0;
    lastNudge = -Infinity;
    lastHeard = now();
    // Task first, then phase: the UI renders the task when the phase changes.
    safe(() => events.onTask(tasks[i], i, tasks.length));
    setPhase("task");
    provider!.setMode("task");
    const line = prompts.taskStart(tasks[i], i, tasks.length);
    provider!.say(line.instructions, line.script);
    clearInterval(watchTimer);
    watchTimer = setInterval(checkSilence, 1000);
  }

  function checkSilence() {
    if (phase !== "task" || agentSpeaking || userSpeaking) return;
    if (now() - lastHeard >= timing.silenceNudgeMs) tryNudge(null);
  }

  function tryNudge(reason: string | null) {
    if (phase !== "task" || agentSpeaking || userSpeaking) return;
    if (nudges >= timing.maxNudgesPerTask || now() - lastNudge < timing.nudgeGapMs) return;
    nudges++;
    lastNudge = now();
    const line = prompts.nudge(reason);
    provider!.say(line.instructions, line.script);
  }

  function onSignal(s: Signal) {
    if (ended) return;
    signals.push(s);
    provider?.addContext(`[context] The user ${s.text}.`);
    // Struggle during a task may justify a nudge, but only if they've gone quiet too.
    if (phase === "task" && now() - lastHeard >= 5000) tryNudge(s.text);
  }

  function finishTask(outcome: TaskOutcome) {
    if (phase !== "task") return;
    clearInterval(watchTimer);
    pendingOutcome = outcome;
    setPhase("rating");
    const line = prompts.ratingAsk(outcome === "stuck");
    provider!.setMode("task");
    provider!.say(line.instructions, line.script);
  }

  function rate(score: number) {
    if (phase !== "rating" || !Number.isInteger(score) || score < 1 || score > 7) return;
    const task = tasks[taskIx];
    const outcome = pendingOutcome ?? "completed";
    pendingOutcome = null;
    results.push({ taskId: task.id, outcome, ease: score, startedAt: taskStartedAt, endedAt: now(), nudges });
    provider!.addContext(`[context] Task "${task.prompt}" ended: ${outcome}, ease ${score}/7.`);
    safe(() => events.onTask(null, taskIx, tasks.length));
    if (clicksOnly) {
      return taskIx + 1 < tasks.length ? startTask(taskIx + 1) : wrapUp();
    }
    beginSegment({ kind: "debrief", taskIx }, prompts.debrief(task, outcome, score, taskIx === tasks.length - 1));
  }

  function wrapUp() {
    finished = true;
    setPhase("wrap-up");
    provider!.setMode("task");
    const line = prompts.goodbye(config);
    provider!.say(line.instructions, line.script);
    // Let the goodbye play, then release everything. The UI calls end() when closed.
    later(500, () => whenAgentQuiet(() => void teardown()));
  }

  function fail(message: string) {
    if (ended) return;
    void teardown();
    setPhase("error", message);
  }

  // --- teardown --------------------------------------------------------------

  function releaseMic() {
    if (mic) deps.releaseMic(mic);
    mic = null;
  }

  let tornDown = false;
  async function teardown() {
    if (tornDown) return;
    tornDown = true;
    if (phase === "task" || phase === "rating") {
      results.push({ taskId: tasks[taskIx].id, outcome: "abandoned", ease: null, startedAt: taskStartedAt, endedAt: now(), nudges });
    }
    const hadLevels = levelsTimer !== undefined;
    clearInterval(levelsTimer);
    clearInterval(watchTimer);
    clearTimeout(segmentTimer);
    afterSpeech = null;
    log?.stop();
    meter?.close();
    meter = null;
    provider?.close();
    const audio = recorder ? await recorder.stop().catch(() => null) : null;
    recorder = null;
    releaseMic();
    sendResult(audio);
    if (hadLevels) safe(() => events.onLevels({ agent: 0, user: 0 }));
  }

  function sendResult(audio: Blob | null) {
    if (resultSent || !startedAt || !deps.onResult) return;
    resultSent = true;
    const result: SessionResult = {
      sessionId,
      projectId: config.projectId,
      studyId: config.studyId,
      provider: provider?.name ?? "none",
      startedAt,
      durationMs: now(),
      finished,
      pageUrl: typeof location !== "undefined" ? location.origin + location.pathname : "",
      mode: clicksOnly ? "clicks" : "voice",
      profile: config.profile,
      transcript: transcript.slice(),
      tasks: results.slice(),
      interactions: log?.entries() ?? [],
      signals: signals.slice(),
    };
    Promise.resolve()
      .then(() => deps.onResult!(result, audio))
      .catch((err) => console.warn("[z2d] result upload failed", err));
  }

  function end() {
    if (ended) return;
    void teardown();
    ended = true;
    timers.forEach(clearTimeout);
    timers.clear();
    setPhase("ended");
  }

  return {
    start: () =>
      start().catch((err) => {
        console.warn("[z2d] session start failed", err);
        fail("Something went wrong starting the session.");
      }),
    completeTask: () => finishTask("completed"),
    stuck: () => finishTask("stuck"),
    rate,
    end,
  };
}
