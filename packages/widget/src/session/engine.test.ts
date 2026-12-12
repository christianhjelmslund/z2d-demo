import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SessionConfig, SessionEvents, SessionPhase, StudyTask, TranscriptEntry } from "./contract";
import { createEngine, type EngineDeps } from "./engine";
import type { InteractionOptions, Signal } from "./interactions";
import { MicDeniedError } from "./mic";
import type { SessionResult } from "./result";
import { createMockProvider } from "./voice/mock";

const TASKS: StudyTask[] = [
  { id: "t1", prompt: "Export last month's report." },
  { id: "t2", prompt: "Invite a teammate." },
];
const CONFIG: SessionConfig = { projectId: "pk_test", tasks: TASKS, reward: "€20 credit" };

function setup(over: Partial<EngineDeps> = {}, mockOpts: Parameters<typeof createMockProvider>[1] = {}) {
  const phases: { phase: SessionPhase; message?: string }[] = [];
  const transcript: TranscriptEntry[] = [];
  const tasks: (string | null)[] = [];
  const results: SessionResult[] = [];
  const mic = { id: "mic" } as unknown as MediaStream;
  const releaseMic = vi.fn();
  let signalSink: ((s: Signal) => void) | null = null;
  const events: SessionEvents = {
    onPhase: (phase, d) => phases.push({ phase, message: d?.message }),
    onLevels: () => {},
    onTranscript: (e) => transcript.push(e),
    onTask: (t) => tasks.push(t?.id ?? null),
  };
  const deps: EngineDeps = {
    provider: (ev) => createMockProvider(ev, { thinkAloud: false, ...mockOpts }),
    acquireMic: vi.fn(async () => mic),
    releaseMic,
    interactions: (o: InteractionOptions) => {
      signalSink = o.onSignal;
      return { stop() {}, entries: () => [], idleFor: () => 0 };
    },
    onResult: (r) => void results.push(r),
    timing: { silenceNudgeMs: 20_000, nudgeGapMs: 25_000, maxNudgesPerTask: 2, levelsIntervalMs: 1000 },
    ...over,
  };
  const session = createEngine(CONFIG, events, deps);
  const phase = () => phases[phases.length - 1]?.phase;
  /** Advance fake time until phase is reached (max 10 min). */
  async function until(target: SessionPhase) {
    for (let i = 0; i < 600 && phase() !== target; i++) await vi.advanceTimersByTimeAsync(1000);
    expect(phase()).toBe(target);
  }
  /** start() and let the mock connect (its connect delay runs on fake timers). */
  async function start() {
    const p = session.start();
    await vi.advanceTimersByTimeAsync(1000);
    await p;
  }
  const agentLines = () => transcript.filter((t) => t.speaker === "agent" && t.final).map((t) => t.text);
  const signal = (text: string) => signalSink?.({ kind: "repeated-hover", text, at: 0 });
  return { session, start, phases, transcript, tasks, results, releaseMic, deps, phase, until, agentLines, signal };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("session engine with the mock provider", () => {
  it("runs the whole flow: intro → tasks with ratings → wrap-up → ended", async () => {
    const s = setup();
    await s.start();
    expect(s.phases.map((p) => p.phase).slice(0, 3)).toEqual(["requesting-mic", "connecting", "interview"]);

    await s.until("task");
    expect(s.tasks).toEqual(["t1"]);
    s.session.completeTask();
    expect(s.phase()).toBe("rating");
    s.session.rate(6);
    expect(s.phase()).toBe("interview");
    expect(s.tasks).toEqual(["t1", null]);

    await s.until("task");
    expect(s.tasks.at(-1)).toBe("t2");
    s.session.stuck();
    s.session.rate(2);

    await s.until("wrap-up");
    await vi.advanceTimersByTimeAsync(15_000);
    expect(s.releaseMic).toHaveBeenCalledTimes(1); // released after goodbye, before the UI closes

    s.session.end();
    expect(s.phase()).toBe("ended");
    await vi.advanceTimersByTimeAsync(0);
    expect(s.results).toHaveLength(1);
    const r = s.results[0];
    expect(r.finished).toBe(true);
    expect(r.tasks.map((t) => [t.taskId, t.outcome, t.ease])).toEqual([
      ["t1", "completed", 6],
      ["t2", "stuck", 2],
    ]);
    expect(r.transcript.some((t) => t.speaker === "user")).toBe(true);
    expect(s.agentLines().at(-1)).toContain("€20 credit");
  });

  it("goes to mic-denied when permission is refused, and start() can retry", async () => {
    let allow = false;
    const s = setup({
      acquireMic: vi.fn(async () => {
        if (!allow) throw new MicDeniedError("Microphone access was blocked.");
        return {} as MediaStream;
      }),
    });
    await s.start();
    expect(s.phases.at(-1)).toEqual({ phase: "mic-denied", message: "Microphone access was blocked." });
    allow = true;
    await s.start();
    expect(s.phase()).toBe("interview");
    s.session.end();
  });

  it("fails to error with a clear message when unconfigured, without asking for the mic", async () => {
    const s = setup({ configError: "Voice agent isn't configured: set data-api on the z2d script tag." });
    await s.start();
    expect(s.phases).toEqual([{ phase: "error", message: "Voice agent isn't configured: set data-api on the z2d script tag." }]);
    expect(s.deps.acquireMic).not.toHaveBeenCalled();
  });

  it("goes to error and releases the mic when the provider can't connect", async () => {
    const s = setup({}, { failConnect: "The voice service refused the call (HTTP 401)." });
    await s.start();
    expect(s.phases.at(-1)).toEqual({ phase: "error", message: "The voice service refused the call (HTTP 401)." });
    expect(s.releaseMic).toHaveBeenCalledTimes(1);
  });

  it("keeps the agent quiet in task mode and nudges only after long silence, at most twice", async () => {
    const s = setup();
    await s.start();
    await s.until("task");
    await vi.advanceTimersByTimeAsync(8_000); // agent reads the task out
    const base = s.agentLines().length;

    await vi.advanceTimersByTimeAsync(10_000);
    expect(s.agentLines().length).toBe(base); // 18s quiet: no nudge yet

    await vi.advanceTimersByTimeAsync(15_000);
    expect(s.agentLines().length).toBe(base + 1);

    await vi.advanceTimersByTimeAsync(5 * 60_000);
    expect(s.agentLines().length).toBe(base + 2); // capped
    expect(s.phase()).toBe("task");
    s.session.end();
  });

  it("sends behaviour signals as context and nudges on struggle once the user is quiet", async () => {
    const s = setup();
    await s.start();
    await s.until("task");
    await vi.advanceTimersByTimeAsync(12_000);
    const base = s.agentLines().length;
    s.signal('hovered "Export" 3x without clicking');
    await vi.advanceTimersByTimeAsync(8_000);
    expect(s.agentLines().length).toBe(base + 1);
    s.session.end();
  });

  it("ignores Complete/Stuck outside a task and ratings outside 1..7", async () => {
    const s = setup();
    await s.start();
    s.session.completeTask();
    s.session.stuck();
    expect(s.phase()).toBe("interview");
    await s.until("task");
    s.session.completeTask();
    s.session.rate(0);
    s.session.rate(8);
    s.session.rate(3.5);
    expect(s.phase()).toBe("rating");
    s.session.rate(7);
    expect(s.phase()).toBe("interview");
    s.session.end();
  });

  it("end() is idempotent, records the open task as abandoned and stops all activity", async () => {
    const s = setup();
    await s.start();
    await s.until("task");
    s.session.end();
    s.session.end();
    expect(s.phases.filter((p) => p.phase === "ended")).toHaveLength(1);
    expect(s.releaseMic).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(0);
    expect(s.results[0].tasks).toEqual([expect.objectContaining({ taskId: "t1", outcome: "abandoned", ease: null })]);
    expect(s.results[0].finished).toBe(false);

    const count = s.transcript.length;
    await vi.advanceTimersByTimeAsync(5 * 60_000);
    expect(s.transcript.length).toBe(count);
    expect(s.phase()).toBe("ended");
  });

  it("end() while the mic prompt is open releases the mic once it arrives", async () => {
    let grant!: (m: MediaStream) => void;
    const s = setup({ acquireMic: () => new Promise((r) => (grant = r)) });
    const started = s.session.start();
    expect(s.phase()).toBe("requesting-mic");
    s.session.end();
    grant({} as MediaStream);
    await started;
    expect(s.phase()).toBe("ended");
    expect(s.releaseMic).toHaveBeenCalledTimes(1);
  });

  it("moves on from an interview part even if the agent never calls advance", async () => {
    const s = setup({ timing: { segmentMaxMs: 30_000 } }, { turnsPerSegment: 99 });
    await s.start();
    await vi.advanceTimersByTimeAsync(29_000);
    expect(s.phase()).toBe("interview");
    await s.until("task");
    s.session.end();
  });

  it("uses the study from the API, and the widget's tasks when that fails", async () => {
    const ok = setup({ loadStudy: async () => ({ studyId: "s1", tasks: [{ id: "api-task", prompt: "From the API." }] }) });
    await ok.start();
    await ok.until("task");
    expect(ok.tasks).toEqual(["api-task"]);
    ok.session.end();

    const down = setup({ loadStudy: async () => Promise.reject(new Error("HTTP 404")) });
    await down.start();
    await down.until("task");
    expect(down.tasks).toEqual(["t1"]);
    down.session.end();
  });

  it("clicks mode: no mic, no voice, straight to tasks, no audio in the upload", async () => {
    const audio: (Blob | null)[] = [];
    const provider = vi.fn();
    const s = setup({ provider, recorder: () => ({ stop: async () => new Blob(["x"]) }), onResult: (r, a) => void (s.results.push(r), audio.push(a)) });
    const engine = createEngine({ ...CONFIG, mode: "clicks", profile: { role: "PM" } } as typeof CONFIG, { onPhase: (p) => s.phases.push({ phase: p }), onLevels() {}, onTranscript() {}, onTask: (t) => s.tasks.push(t?.id ?? null) }, s.deps);
    await engine.start();
    expect(s.phase()).toBe("task");
    engine.completeTask();
    engine.rate(5);
    expect(s.tasks.at(-1)).toBe("t2");
    engine.stuck();
    engine.rate(2);
    expect(s.phase()).toBe("wrap-up");
    await vi.advanceTimersByTimeAsync(1000);
    engine.end();
    await vi.advanceTimersByTimeAsync(0);
    expect(s.deps.acquireMic).not.toHaveBeenCalled();
    expect(provider).not.toHaveBeenCalled();
    expect(s.phases.map((p) => p.phase)).not.toContain("requesting-mic");
    expect(audio).toEqual([null]);
    expect(s.results[0]).toMatchObject({ mode: "clicks", profile: { role: "PM" }, tasks: [{ outcome: "completed" }, { outcome: "stuck" }] });
  });
});
