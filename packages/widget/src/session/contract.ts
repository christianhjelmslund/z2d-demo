// Contract between the widget UI (src/ui, src/index.ts) and the session engine
// (src/session). The UI renders state and forwards user intent; the engine owns
// mic, voice agent, recording and transport. Change this file only by agreement
// between both sides: it is the seam that lets them be built independently.

export type SessionPhase =
  | "idle"            // nothing started
  | "requesting-mic"  // browser permission prompt is open
  | "mic-denied"      // user refused or no device; UI offers a retry/explain
  | "connecting"      // getting a token, opening the voice connection
  | "interview"       // agent and user talking freely
  | "task"            // user is doing a task; agent mostly silent
  | "rating"          // asking the 1–7 ease rating for the task just finished
  | "wrap-up"         // thank-you + reward
  | "ended"
  | "error";

export interface StudyTask {
  id: string;
  /** What the user is asked to do, shown in the panel and spoken by the agent. */
  prompt: string;
}

export interface SessionConfig {
  projectId: string;
  studyId?: string;
  tasks: StudyTask[];
  /** e.g. "€20 credit". Shown in UI, mentioned by the agent. */
  reward?: string;
  /** "voice" (default): voice conversation + click log. "clicks": no mic; tasks, rating and click log only. */
  mode?: "voice" | "clicks";
  /** Optional answers from the profile step (data-ask), e.g. { age: "25–34", role: "Designer" }. Skipped answers are absent. */
  profile?: Record<string, string>;
}

export interface TranscriptEntry {
  speaker: "agent" | "user";
  text: string;
  /** ms since session start */
  at: number;
  final: boolean;
}

export interface SessionEvents {
  onPhase(phase: SessionPhase, detail?: { message?: string }): void;
  /** 0..1, ~30 Hz while audio flows. Drives waveforms. */
  onLevels(levels: { agent: number; user: number }): void;
  onTranscript(entry: TranscriptEntry): void;
  /** Current task, or null when not in a task. */
  onTask(task: StudyTask | null, index: number, total: number): void;
}

export interface Session {
  /** Called after the user accepted consent. Requests mic, connects. */
  start(): Promise<void>;
  completeTask(): void;
  stuck(): void;
  /** Answer to the rating phase. score is 1..7. */
  rate(score: number): void;
  /** User closed the panel or session finished. Idempotent. */
  end(): void;
}

export type CreateSession = (config: SessionConfig, events: SessionEvents) => Session;
