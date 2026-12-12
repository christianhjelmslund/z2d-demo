// Session engine entry. Loaded lazily by the widget after the user clicks Start:
//   const { createSession } = await import("./session");
//
// Which voice provider runs is decided by the z2d <script> tag (or configureSession):
//   data-api="https://api.example.com"   our backend: mints voice tokens, stores results
//   data-voice="mock" | "openai"         default: "openai" when data-api is set, else "mock"
// With no data-api the whole session runs offline on a scripted mock agent.

import type { CreateSession, SessionConfig } from "./contract";
import { startRemoteSession, uploadResult } from "./api";
import { createEngine, type EngineDeps } from "./engine";
import { startInteractionLog } from "./interactions";
import { acquireMic, createLevelMeter, releaseStream } from "./mic";
import { startVoiceRecorder } from "./recorder";
import type { SessionResult } from "./result";
import { createMockProvider, type MockOptions } from "./voice/mock";
import { createOpenAIProvider } from "./voice/openai";

export type VoiceProviderName = "mock" | "openai";

export interface SessionOptions {
  apiUrl?: string;
  voice?: VoiceProviderName;
  mock?: MockOptions;
}

let overrides: SessionOptions = {};

/** Override what the script tag says (tests, demos, the JS API). */
export function configureSession(opts: SessionOptions): void {
  overrides = { ...overrides, ...opts };
}

export function resolveOptions(): SessionOptions {
  const tag = typeof document !== "undefined" ? document.querySelector<HTMLScriptElement>("script[data-project]") : null;
  const apiUrl = overrides.apiUrl ?? tag?.dataset.api ?? undefined;
  const voiceAttr = overrides.voice ?? (tag?.dataset.voice as VoiceProviderName | undefined);
  return { apiUrl, voice: voiceAttr ?? (apiUrl ? "openai" : "mock"), mock: overrides.mock };
}

export const createSession: CreateSession = (config: SessionConfig, events) => {
  const opts = resolveOptions();
  const deps: EngineDeps = {
    provider: opts.voice === "openai" ? createOpenAIProvider : (ev) => createMockProvider(ev, opts.mock),
    acquireMic,
    releaseMic: releaseStream,
    meter: createLevelMeter,
    recorder: startVoiceRecorder,
    interactions: startInteractionLog,
    onResult: (result: SessionResult, audio: Blob | null) =>
      opts.apiUrl ? uploadResult(opts.apiUrl, result, audio) : console.info("[z2d] session result (no data-api set, not uploaded)", result),
  };
  if (opts.voice === "openai") {
    if (!opts.apiUrl) {
      deps.configError = "Voice agent isn't configured: set data-api on the z2d script tag.";
    } else {
      const apiUrl = opts.apiUrl;
      deps.startRemote = () =>
        startRemoteSession(apiUrl, {
          projectId: config.projectId,
          studyId: config.studyId,
          tasks: config.tasks,
          reward: config.reward,
        });
    }
  } else if (opts.voice !== "mock") {
    deps.configError = `Unknown voice provider "${opts.voice}".`;
  }
  return createEngine(config, events, deps);
};

export type { SessionResult } from "./result";
