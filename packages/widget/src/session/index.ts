// Session engine entry. Loaded lazily by the widget after the user clicks Start:
//   const { createSession } = await import("./session");
//
// Configured by the Bolo <script> tag (or configureSession):
//   data-api="https://api.example.com"   backend (docs/api.md); default http://localhost:3003
//   data-voice="mock"                    force the offline mock agent
// The voice provider follows the API: when it has no voice key it answers
// provider "mock", and when it is unreachable we run offline on the mock too.

import type { CreateSession, SessionConfig } from "./contract";
import { loadStudy, startRemoteSession, uploadResult } from "./api";
import { createEngine, type EngineDeps } from "./engine";
import { startInteractionLog } from "./interactions";
import { acquireMic, createLevelMeter, releaseStream } from "./mic";
import { startVoiceRecorder } from "./recorder";
import type { SessionResult } from "./result";
import { createMockProvider, type MockOptions } from "./voice/mock";
import { createOpenAIProvider } from "./voice/openai";

export const DEFAULT_API_URL = "http://localhost:3003";

export interface SessionOptions {
  apiUrl?: string;
  /** "mock" forces the offline agent; "auto" (default) follows the API's answer. */
  voice?: "auto" | "mock";
  mock?: MockOptions;
}

let overrides: SessionOptions = {};

/** Override what the script tag says (tests, demos, the JS API). */
export function configureSession(opts: SessionOptions): void {
  overrides = { ...overrides, ...opts };
}

export function resolveOptions(): Required<Pick<SessionOptions, "apiUrl" | "voice">> & SessionOptions {
  const tag = typeof document !== "undefined" ? document.querySelector<HTMLScriptElement>("script[data-project]") : null;
  return {
    apiUrl: overrides.apiUrl ?? tag?.dataset.api ?? DEFAULT_API_URL,
    voice: overrides.voice ?? (tag?.dataset.voice === "mock" ? "mock" : "auto"),
    mock: overrides.mock,
  };
}

export const createSession: CreateSession = (config: SessionConfig, events) => {
  const opts = resolveOptions();
  const deps: EngineDeps = {
    provider: (ev, token) =>
      // TODO(voice): the OpenAI Realtime WebRTC provider is written but untested against a live key.
      opts.voice !== "mock" && token?.provider === "openai-realtime" && token.clientSecret
        ? createOpenAIProvider(ev)
        : createMockProvider(ev, opts.mock),
    acquireMic,
    releaseMic: releaseStream,
    meter: createLevelMeter,
    recorder: startVoiceRecorder,
    interactions: startInteractionLog,
    loadStudy: () => loadStudy(opts.apiUrl, config.projectId),
    startRemote: (config) =>
      startRemoteSession(opts.apiUrl, {
        projectId: config.projectId,
        studyId: config.studyId,
        tasks: config.tasks,
        reward: config.reward,
        pageUrl: location.origin + location.pathname,
        mode: (config as { mode?: "voice" | "clicks" }).mode ?? "voice",
        profile: (config as { profile?: Record<string, string> }).profile,
      }),
    onResult: (result: SessionResult, audio: Blob | null) =>
      result.sessionId.startsWith("local-")
        ? console.info("[z2d] session result (API unreachable, not uploaded)", result)
        : uploadResult(opts.apiUrl, result, audio),
  };
  return createEngine(config, events, deps);
};

export type { SessionResult } from "./result";
