// Short-lived voice credentials for the browser. The real API key never
// leaves the server: we exchange it for an ephemeral client secret
// (OpenAI Realtime, WebRTC) that the widget uses to open its call.

import { boundFetch } from "./store.js";

export interface VoiceToken {
  provider: string;
  clientSecret: string;
  callsUrl?: string;
  model?: string;
  expiresAt?: number;
}

export interface VoiceMinter {
  readonly provider: string;
  mint(opts?: { sessionId?: string }): Promise<VoiceToken>;
}

export class VoiceNotConfigured extends Error {}

export const MOCK_VOICE: VoiceToken = { provider: "mock", clientSecret: "" };

export class OpenAIRealtimeMinter implements VoiceMinter {
  readonly provider = "openai-realtime";

  constructor(
    private apiKey: string,
    private model = "gpt-realtime",
    private voice = "marin",
    private ttlSeconds = 600,
    private fetchImpl: typeof fetch = boundFetch,
  ) {}

  async mint(): Promise<VoiceToken> {
    const res = await this.fetchImpl("https://api.openai.com/v1/realtime/client_secrets", {
      method: "POST",
      headers: { authorization: `Bearer ${this.apiKey}`, "content-type": "application/json" },
      body: JSON.stringify({
        expires_after: { anchor: "created_at", seconds: this.ttlSeconds },
        session: { type: "realtime", model: this.model, audio: { output: { voice: this.voice } } },
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      throw new Error(`OpenAI client_secrets answered HTTP ${res.status}: ${body.slice(0, 200)}`);
    }
    const data = (await res.json()) as { value?: string; expires_at?: number };
    if (!data.value) throw new Error("OpenAI client_secrets returned no value");
    return {
      provider: this.provider,
      clientSecret: data.value,
      callsUrl: "https://api.openai.com/v1/realtime/calls",
      model: this.model,
      expiresAt: data.expires_at ? data.expires_at * 1000 : Date.now() + this.ttlSeconds * 1000,
    };
  }
}
