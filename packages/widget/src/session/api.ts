// Client for apps/api (contract: docs/api.md): start a session (returns the
// voice token, provider "mock" when the server has no voice key), then upload
// the result and the mic recording at the end.

import type { VoiceToken } from "./voice/types";
import type { SessionResult } from "./result";

export interface StartedSession {
  sessionId: string;
  voice: VoiceToken;
}

export async function startRemoteSession(
  apiUrl: string,
  body: { projectId: string; studyId?: string; tasks: { id: string; prompt: string }[]; reward?: string; pageUrl?: string; mode?: "voice" | "clicks"; profile?: Record<string, string> },
): Promise<StartedSession> {
  let res: Response;
  try {
    res = await fetch(`${apiUrl.replace(/\/$/, "")}/v1/sessions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error("Couldn't reach the interview service. Check your connection and try again.");
  }
  if (!res.ok) {
    const detail = await res.json().catch(() => null);
    throw new Error(detail?.error || `The interview service refused to start (HTTP ${res.status}).`);
  }
  return (await res.json()) as StartedSession;
}

export interface Study {
  studyId?: string;
  reward?: string;
  feature?: string;
  tasks: { id: string; prompt: string }[];
}

/** The project's live study. Rejects on any failure; the caller falls back. */
export async function loadStudy(apiUrl: string, projectId: string): Promise<Study> {
  const res = await fetch(`${apiUrl.replace(/\/$/, "")}/v1/projects/${encodeURIComponent(projectId)}/study`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const study = (await res.json()) as Study;
  if (!Array.isArray(study?.tasks)) throw new Error("no tasks in study");
  return study;
}

export async function uploadResult(apiUrl: string, result: SessionResult, audio: Blob | null): Promise<void> {
  const base = `${apiUrl.replace(/\/$/, "")}/v1/sessions/${encodeURIComponent(result.sessionId)}`;
  await fetch(`${base}/result`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(result),
    keepalive: true,
  });
  if (audio) {
    await fetch(`${base}/audio`, { method: "POST", headers: { "Content-Type": audio.type || "audio/webm" }, body: audio });
  }
}
