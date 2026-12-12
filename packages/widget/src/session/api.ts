// Client for apps/api: one call to start a session (returns the voice token),
// one to upload results at the end. All optional: with no apiUrl the widget
// runs fully offline with the mock provider.

import type { VoiceToken } from "./voice/types";
import type { SessionResult } from "./result";

export interface StartedSession {
  sessionId: string;
  voice: VoiceToken;
}

export async function startRemoteSession(
  apiUrl: string,
  body: { projectId: string; studyId?: string; tasks: { id: string; prompt: string }[]; reward?: string },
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
