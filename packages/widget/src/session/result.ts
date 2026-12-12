// What a finished (or abandoned) session produces, uploaded to the API.

import type { TranscriptEntry } from "./contract";
import type { Interaction, Signal } from "./interactions";

export type TaskOutcome = "completed" | "stuck" | "abandoned";

export interface TaskResult {
  taskId: string;
  outcome: TaskOutcome;
  /** 1..7, null if the user left before rating. */
  ease: number | null;
  startedAt: number;
  endedAt: number;
  nudges: number;
}

export interface SessionResult {
  sessionId: string;
  projectId: string;
  studyId?: string;
  provider: string;
  /** epoch ms; every other time is ms since this. */
  startedAt: number;
  durationMs: number;
  /** true if the user went all the way to the goodbye. */
  finished: boolean;
  pageUrl: string;
  mode: "voice" | "clicks";
  /** Answers to the company's profile questions (data-ask), e.g. { age: "25-34" }. */
  profile?: Record<string, string>;
  transcript: TranscriptEntry[];
  tasks: TaskResult[];
  interactions: Interaction[];
  signals: Signal[];
}
