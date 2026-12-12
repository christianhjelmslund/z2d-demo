// OpenAI Realtime over WebRTC, browser-direct. The browser never sees an API
// key: our API mints a short-lived client secret (POST /v1/realtime/client_secrets,
// with the session config: model, voice, transcription, tools) and the browser
// uses it once to post its SDP offer to /v1/realtime/calls. Audio flows over the
// peer connection; control and transcripts over the "oai-events" data channel.

import type { AgentMode, VoiceProvider, VoiceProviderEvents } from "./types";

const DEFAULT_CALLS_URL = "https://api.openai.com/v1/realtime/calls";

type ServerEvent = { type: string; [k: string]: any };

export function createOpenAIProvider(events: VoiceProviderEvents): VoiceProvider {
  let pc: RTCPeerConnection | null = null;
  let dc: RTCDataChannel | null = null;
  let audioEl: HTMLAudioElement | null = null;
  let ctx: AudioContext | null = null;
  let analyser: AnalyserNode | null = null;
  let buf: Float32Array<ArrayBuffer> | null = null;
  let closed = false;
  let mode: AgentMode = "interview";
  let responseActive = false;
  const userText = new Map<string, string>(); // item_id → partial transcript
  let agentText = "";

  function send(event: Record<string, unknown>) {
    if (dc?.readyState === "open") dc.send(JSON.stringify(event));
  }

  function applyMode() {
    const auto = mode === "interview";
    send({
      type: "session.update",
      session: {
        type: "realtime",
        audio: {
          input: {
            turn_detection: { type: "semantic_vad", create_response: auto, interrupt_response: auto },
          },
        },
      },
    });
  }

  function onServerEvent(e: ServerEvent) {
    switch (e.type) {
      case "input_audio_buffer.speech_started":
        events.onUserSpeech(true);
        break;
      case "input_audio_buffer.speech_stopped":
        events.onUserSpeech(false);
        break;
      case "conversation.item.input_audio_transcription.delta": {
        const text = (userText.get(e.item_id) ?? "") + (e.delta ?? "");
        userText.set(e.item_id, text);
        events.onTranscript("user", text, false);
        break;
      }
      case "conversation.item.input_audio_transcription.completed":
        userText.delete(e.item_id);
        if (e.transcript?.trim()) events.onTranscript("user", e.transcript.trim(), true);
        break;
      case "response.created":
        responseActive = true;
        break;
      case "response.done":
        responseActive = false;
        break;
      case "response.output_audio_transcript.delta":
        agentText += e.delta ?? "";
        events.onTranscript("agent", agentText, false);
        break;
      case "response.output_audio_transcript.done":
        events.onTranscript("agent", e.transcript ?? agentText, true);
        agentText = "";
        break;
      case "output_audio_buffer.started":
        events.onAgentSpeaking(true);
        break;
      case "output_audio_buffer.stopped":
      case "output_audio_buffer.cleared":
        events.onAgentSpeaking(false);
        break;
      case "response.function_call_arguments.done":
        // Acknowledge so the conversation stays valid; the engine decides what's next.
        send({ type: "conversation.item.create", item: { type: "function_call_output", call_id: e.call_id, output: "ok" } });
        if (e.name === "advance") events.onAgentAction("advance");
        break;
      case "error":
        // Non-fatal (e.g. cancelling a response that already finished): log only.
        console.warn("[z2d] realtime error", e.error?.message ?? e);
        break;
    }
  }

  return {
    name: "openai",

    async connect({ mic, token }) {
      if (!token?.clientSecret) {
        throw new Error("Voice agent isn't configured: the API returned no voice token.");
      }
      if (typeof RTCPeerConnection === "undefined") {
        throw new Error("This browser doesn't support live audio (WebRTC).");
      }
      pc = new RTCPeerConnection();
      audioEl = new Audio();
      audioEl.autoplay = true;
      pc.ontrack = (ev) => {
        const [stream] = ev.streams;
        if (!audioEl || !stream) return;
        audioEl.srcObject = stream;
        try {
          ctx = new AudioContext();
          analyser = ctx.createAnalyser();
          analyser.fftSize = 512;
          buf = new Float32Array(analyser.fftSize);
          ctx.createMediaStreamSource(stream).connect(analyser);
        } catch {
          /* levels are cosmetic */
        }
      };
      pc.onconnectionstatechange = () => {
        if (!closed && (pc?.connectionState === "failed" || pc?.connectionState === "disconnected")) {
          events.onError("The connection to the interviewer was lost.");
        }
      };
      mic.getAudioTracks().forEach((t) => pc!.addTrack(t, mic));

      dc = pc.createDataChannel("oai-events");
      const opened = new Promise<void>((resolve, reject) => {
        dc!.onopen = () => resolve();
        dc!.onerror = () => reject(new Error("Couldn't open the control channel."));
      });
      dc.onmessage = (m) => {
        try {
          onServerEvent(JSON.parse(m.data));
        } catch (err) {
          console.warn("[z2d] bad realtime event", err);
        }
      };

      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      const url = token.callsUrl ?? (token.model ? `${DEFAULT_CALLS_URL}?model=${encodeURIComponent(token.model)}` : DEFAULT_CALLS_URL);
      let res: Response;
      try {
        res = await fetch(url, {
          method: "POST",
          body: offer.sdp,
          headers: { Authorization: `Bearer ${token.clientSecret}`, "Content-Type": "application/sdp" },
        });
      } catch {
        throw new Error("Couldn't reach the voice service.");
      }
      if (!res.ok) throw new Error(`The voice service refused the call (HTTP ${res.status}).`);
      await pc.setRemoteDescription({ type: "answer", sdp: await res.text() });

      const timeout = new Promise<never>((_, reject) => setTimeout(() => reject(new Error("Timed out connecting to the interviewer.")), 15_000));
      await Promise.race([opened, timeout]);
      applyMode();
    },

    setMode(next) {
      if (next === mode) return;
      mode = next;
      applyMode();
    },

    say(instructions) {
      if (responseActive) {
        send({ type: "response.cancel" });
        send({ type: "output_audio_buffer.clear" });
      }
      send({ type: "response.create", response: { instructions } });
    },

    addContext(text) {
      send({
        type: "conversation.item.create",
        item: { type: "message", role: "system", content: [{ type: "input_text", text }] },
      });
    },

    agentLevel() {
      if (!analyser || !buf) return 0;
      analyser.getFloatTimeDomainData(buf);
      let sum = 0;
      for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
      return Math.min(1, Math.sqrt(sum / buf.length) * 6);
    },

    close() {
      if (closed) return;
      closed = true;
      try {
        dc?.close();
        pc?.getSenders().forEach((s) => s.track && pc?.removeTrack(s));
        pc?.close();
      } catch {
        /* already closed */
      }
      if (audioEl) {
        audioEl.srcObject = null;
        audioEl = null;
      }
      void ctx?.close().catch(() => {});
      pc = null;
      dc = null;
    },
  };
}
