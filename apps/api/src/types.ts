// Wire types. The upload shapes mirror the engine's
// packages/widget/src/session/{contract,result,interactions}.ts; they are
// copied, not imported, so the API builds on its own. docs/api.md is the
// contract both sides follow.

export interface TranscriptEntry {
  speaker: "agent" | "user";
  text: string;
  /** ms since session start */
  at: number;
  final: boolean;
}

export interface Interaction {
  type: "click" | "hover" | "page";
  at: number;
  target: string;
  path: string;
}

export interface Signal {
  kind: string;
  text: string;
  at: number;
}

export type ReportedOutcome = "completed" | "stuck" | "abandoned";

export interface TaskResultIn {
  taskId: string;
  outcome: ReportedOutcome;
  ease: number | null;
  startedAt: number;
  endedAt: number;
  nudges: number;
}

/** The engine's SessionResult. */
export interface SessionUpload {
  sessionId: string;
  projectId: string;
  studyId?: string;
  provider: string;
  startedAt: number;
  durationMs: number;
  finished: boolean;
  pageUrl: string;
  transcript: TranscriptEntry[];
  tasks: TaskResultIn[];
  interactions: Interaction[];
  signals: Signal[];
}

export interface SuccessCheck {
  /** a page/click path contains this */
  path?: string;
  /** a click target contains this (case-insensitive) */
  clicked?: string;
}

export interface StudyTask {
  id: string;
  prompt: string;
  success?: SuccessCheck;
}

export interface Study {
  tasks: StudyTask[];
  reward?: string;
}

export interface Consent {
  given: boolean;
  at: number;
  text?: string;
}

export type Mode = "voice" | "clicks";

export type SessionStatus = "started" | "finalized" | "processed" | "failed";

export interface Meta {
  sessionId: string;
  projectId: string;
  studyId?: string;
  status: SessionStatus;
  createdAt: number;
  updatedAt: number;
  finalizedAt?: number;
  processedAt?: number;
  /** last checkpoint received, epoch ms */
  checkpointAt?: number;
  userAgent?: string;
  origin?: string;
  pageUrl?: string;
  consent?: Consent;
  /** "voice" (default) or "clicks" */
  mode?: Mode;
  /** answers to the project's `ask` questions, e.g. { age: "25-34", role: "PM" } */
  profile?: Record<string, string>;
  /** raw files removed after processing */
  purgedAt?: number;
  voiceProvider?: string;
  provider?: string;
  startedAt?: number;
  durationMs?: number;
  finished?: boolean;
  /** finalised by the server from a checkpoint because the tab went away */
  abandoned?: boolean;
  hasAudio?: boolean;
  /** why audio was not stored (hosted store size limit) */
  audioNote?: string;
  error?: string | null;
}

export type FinalOutcome = "completed" | "false-success" | "stuck" | "abandoned";

export interface TaskReport {
  taskId: string;
  prompt: string | null;
  outcome: FinalOutcome;
  reported: ReportedOutcome;
  verified: boolean | null;
  ease: number | null;
  durationMs: number;
  nudges: number;
  clicks: number;
  pages: string[];
  longestIdleMs: number;
  signals: string[];
}

export interface Quote {
  text: string;
  at: number;
  taskId: string | null;
}

export interface Result {
  sessionId: string;
  projectId: string;
  studyId?: string;
  processedAt: number;
  summarizer: string;
  finished: boolean;
  abandoned: boolean;
  durationMs: number;
  tasks: TaskReport[];
  ease: { mean: number | null; ratings: number[] };
  signals: (Signal & { taskId: string | null })[];
  quotes: Quote[];
  summary: string;
  themes: string[];
}

export interface Delivery {
  /** host only: webhook URLs are secrets */
  host: string;
  ok: boolean;
  status?: number;
  error?: string;
  at: number;
}

export interface Notification {
  event: "session.processed";
  /** outcome of the POST to the project's notifyUrl, if it has one */
  delivery?: Delivery;
  sentAt: number;
  sessionId: string;
  projectId: string;
  studyId?: string;
  result: Result;
}
