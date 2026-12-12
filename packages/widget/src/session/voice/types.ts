// The engine talks to a voice agent only through this interface, so the
// provider (offline mock, OpenAI Realtime, later others) can be swapped without
// touching the state machine.

export type AgentMode = "interview" | "task";

export interface VoiceProviderEvents {
  /**
   * Transcript text. `text` is the full text of the current utterance so far
   * (not a delta), so a consumer can replace the previous partial of the same
   * speaker. `final` marks the end of the utterance.
   */
  onTranscript(speaker: "agent" | "user", text: string, final: boolean): void;
  /** The user started / stopped speaking (voice activity). */
  onUserSpeech(speaking: boolean): void;
  /** Agent audio started / stopped playing. */
  onAgentSpeaking(speaking: boolean): void;
  /**
   * The agent asked to move on (tool call). "advance": the current interview
   * part is done, go to the next step.
   */
  onAgentAction(action: "advance"): void;
  /** Fatal provider failure after connect (connection dropped, etc). */
  onError(message: string): void;
}

/** Short-lived credentials from our API (POST /v1/sessions). */
export interface VoiceToken {
  provider: string;
  /** Ephemeral client secret; expires in minutes. Never a real API key. */
  clientSecret: string;
  /** Where the browser sends its SDP offer. */
  callsUrl?: string;
  model?: string;
  expiresAt?: number;
}

export interface ConnectOptions {
  mic: MediaStream;
  /** Session-wide context the agent gets at the start (tasks, reward). */
  briefing: string;
  token?: VoiceToken;
}

export interface VoiceProvider {
  readonly name: string;
  /** Resolves once audio can flow. Rejects with a user-presentable Error. */
  connect(opts: ConnectOptions): Promise<void>;
  /**
   * interview: agent replies automatically when the user stops talking.
   * task: agent never replies on its own; user speech is still transcribed.
   */
  setMode(mode: AgentMode): void;
  /**
   * Make the agent speak now, following these instructions. `script` is a
   * plain line that conveys the same thing: the offline mock speaks it
   * verbatim; real providers ignore it.
   */
  say(instructions: string, script?: string): void;
  /** Add silent context (behaviour signals, outcomes). Triggers no reply. */
  addContext(text: string): void;
  /** 0..1 current agent output level. */
  agentLevel(): number;
  /** Synthetic user level (mock only); real providers return 0 and the mic meter is used. */
  userLevel?(): number;
  /** Release everything. Idempotent. */
  close(): void;
}

export type VoiceProviderFactory = (events: VoiceProviderEvents) => VoiceProvider;
