# Session engine (`packages/widget/src/session`)

The business logic behind the widget. It implements `CreateSession` from
`contract.ts`; the UI only renders phases and forwards Complete / I'm stuck / rating.

## Recommendation: OpenAI Realtime over WebRTC, browser-direct

Use `gpt-realtime-2.1-mini` by default and `gpt-realtime-2.1` where quality matters.

- **Silent task mode is a documented switch.** `session.update` with
  `turn_detection.create_response: false, interrupt_response: false`. The user's
  speech is still transcribed (`conversation.item.input_audio_transcription.*`),
  and it can be switched back mid-session. A nudge is `response.create` with `instructions`.
- **The key never reaches the browser.** The API mints an ephemeral secret
  (`POST /v1/realtime/client_secrets`, TTL 10 min by default). The browser posts its
  SDP to `/v1/realtime/calls` with that secret.
- **Live context.** `conversation.item.create` with role `system`, e.g. `[context] The user hovered "Export" 3x without clicking`.
- **Cost.** About $0.17 per 15-minute session on mini and $0.42 on the full model.
  These are estimates and assume caching works.
- **EU.** `eu.api.openai.com` serves Realtime after sales approval, at +10%.
  Ask OpenAI to confirm that `/client_secrets` and `/calls` work there.
- **Alternatives.**
  - LiveKit Agents: best fallback. EU regions, hard server-side turn control, about +$0.16 per session.
  - Gemini Live: cheapest, but WebSocket only, 15-minute audio cap, and no reliable "don't reply" switch.
  - ElevenLabs: billed per minute, including silence. Silence depends on the model choosing to call `skip_turn`.

Raw research notes, with sources, are kept outside the repo. Latency is not
published by any vendor, so measure P50/P90 ourselves.

## What the engine does

```
idle → requesting-mic (→ mic-denied, start() retries) → connecting
     → interview (intro) → [task → rating → interview (debrief)] × tasks → wrap-up → ended
any → error (clear message)
```

- **Voice**: a `VoiceProvider` interface (`voice/types.ts`).
  - `mock.ts`: scripted agent and user, fully offline. It follows interview/task
    mode and is used whenever the API answers `provider: "mock"` or can't be reached.
  - `openai.ts`: the WebRTC provider. It is written but not yet tested against a live key (TODO).
- **Task mode**: the agent reads the task out, then stays quiet.
  - It nudges after 25 s of silence, or after a struggle signal once the user has gone quiet.
  - At most 2 nudges per task, at least 30 s apart.
  - Complete / I'm stuck → rating 1–7 → a short debrief interview.
- **Agent turns**: the agent ends an interview part by calling an `advance`
  tool. A 2-minute cap moves on even if it never calls the tool.
- **Recording**: the user's mic via `MediaRecorder` (webm/opus, 32 kbps), plus
  transcripts from both sides.
- **Page interactions** (`interactions.ts`): plain DOM listeners in the
  Hotjar style, no rrweb for the MVP.
  - It logs clicks, hovers of 300 ms or more on controls, and page and route changes.
  - Labels come from `aria-label`, `title` or text; input values are never read.
  - It derives rage clicks and repeated hovers, at most once per 30 s each.
  - These are sent to the agent as context.
  - rrweb (`@rrweb/record` 2.4, about 22 KB gzipped) is the later upgrade for visual replay.
- **`end()`** is idempotent. It stops listeners and timers, closes the voice
  connection and releases the mic. It records an unfinished task as
  `abandoned` and uploads the result.

## Backend

Contract: `docs/api.md` (owned by `apps/api`).
- **Base URL**: `data-api` on the script tag, default `http://localhost:3003`.
- **Start**: `POST /v1/sessions` returns the session id and voice token.
- **End**: `POST /v1/sessions/:id/result` and `/audio`.
- **No API reachable**: the session runs offline and only logs its result.
