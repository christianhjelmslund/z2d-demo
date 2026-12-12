# Bolo API (`apps/api`)

The backend for the widget. The browser starts a session, uploads what it
recorded, the API stores it in a folder, processes it into a result and sends
that result to the company. Everything heavy is behind an interface and mocked
by default, so it runs with no keys and no database.

```
widget ──POST /v1/sessions──────────────▶ api ── mints voice token (or "mock")
widget ──POST /v1/sessions/:id/checkpoint▶ api ── data/sessions/<id>/checkpoint.json (optional, during the session)
widget ──POST /v1/sessions/:id/audio─────▶ api ── data/sessions/<id>/audio.webm
widget ──POST /v1/sessions/:id/result────▶ api ── writes session files, enqueues processing
                                              └─▶ processor ── result.json
                                                     └─▶ notifier ── data/outbox/<id>.json (+ webhook)
dashboard ──GET /v1/projects/:pid/sessions, GET /v1/sessions/:id
```

Run it: `pnpm api` (port **3003**, override with `PORT`). CORS is open (`*`): local
dev origins and the public site https://peareasy.github.io both work. That
page is public HTTPS calling `localhost`, so Chrome's Private Network Access
sends `Access-Control-Request-Private-Network: true` in the preflight; the API
answers `Access-Control-Allow-Private-Network: true`. Data lives in `apps/api/data/` (override with `Z2D_DATA_DIR`),
gitignored and created on start.

All bodies are JSON unless noted. Errors are `{ "error": "<human readable>" }`
with a 4xx/5xx status. Ids (`sessionId`, `projectId`) must match
`[A-Za-z0-9_-]{1,80}`.

## Raw data and the privacy switch

By default every file stays in `data/sessions/<id>/`: the recordings and logs
are the demo output for now.

`Z2D_DELETE_RAW_AFTER_PROCESSING=1` turns on the privacy promise: as soon as
`result.json` is written, every other file in the session folder is removed
(audio, transcript, interaction log, signals, tasks, checkpoint, study copy),
`meta.purgedAt` is set, and audio posted after `/result` is accepted (`204`)
and discarded. What remains then:

- `meta.json`: ids, status, timestamps, user agent, origin, page URL without
  query or fragment, consent, `mode`, `profile` (the short answers to `ask`),
  duration and flags. No transcript, no audio, no interaction log.
- `result.json`: aggregates (per-task outcome, ease, clicks, pages, idle time,
  signal texts), up to 3 user quotes of at most 160 characters each, and a
  summary. Never the full transcript or any agent line.
- `data/outbox/<id>.json`: the notification, i.e. the same `result.json`.

Either way, page URLs are stored without query or fragment and quotes are
capped at 160 characters.

## Endpoints

### `POST /v1/projects` — create a project (landing page "Try it out")

```jsonc
{
  "feature": "Reports",                 // required, ≤100 chars
  "mode": "voice" | "clicks",           // default "voice"
  "ask": ["age", "role"],               // optional, ≤10 short field names
  "reward": "€20 credit",               // optional
  "color": "#5b5bd6",                   // optional hex
  "notifyUrl": "https://hooks.slack.com/services/…",  // optional, https only: gets each result
  "tasks": [ { "prompt": "Find last month's report" } ]   // 1..10, ≤300 chars each
}
```

Response `201` `{ "projectId": "p_1a2b3c4d5e", "studyId": "st_m4k2x9" }`.
Stored as `data/projects/<projectId>/study.json` with task ids `t1`, `t2`, …,
served by `GET /v1/projects/:projectId/study`. `400` with `{ error }` on bad input.
That GET never returns `notifyUrl` (webhook URLs are secrets); it returns
`"notify": true|false` instead.

**Result delivery.** If the project has a `notifyUrl`, then after each session
is processed the API POSTs this JSON to it (5 s timeout):

```jsonc
{
  "text": "Bolo: new session on Reports: 1 of 1 task completed, ease 6/7. https://<origin>/results.html?project=p_1a2b3c4d5e",
  "sessionId": "s_…", "projectId": "p_1a2b3c4d5e", "result": Result
}
```

A Slack incoming webhook takes this payload as-is, since it reads `text`. A
failed delivery never fails processing. Its outcome goes into the outbox
entry as `"delivery": { "host", "ok", "status"?, "error"?, "at" }`; only the
host is recorded, not the URL. The results link's `<origin>` is
`Z2D_PUBLIC_URL`. When that is unset, it is the request's origin on the
Worker and `http://localhost:3002` on Node. On the Worker, delivery runs
inside `ctx.waitUntil` along with processing.

### `POST /v1/sessions` — start a session

Called by the engine after the user accepted consent, before connecting voice.

Request:

```jsonc
{
  "projectId": "acme",            // required
  "studyId": "export-v2",         // optional
  "tasks": [                      // the study's tasks, as shown to the user
    {
      "id": "export",
      "prompt": "Export last month's report as CSV",
      // optional: how the server verifies a "Complete". See "Success checks".
      "success": { "path": "/reports/export/done" }
    }
  ],
  "reward": "€20 credit",         // optional
  "pageUrl": "https://app.acme.com/reports",  // optional, also taken from Referer
  "consent": { "given": true, "at": 1765540000000, "text": "..." },  // optional; default: given now
  "mode": "voice" | "clicks",          // optional, stored in meta
  "profile": { "age": "25-34", "role": "PM" }  // optional answers to the project's ask; ≤10 keys, values ≤80 chars
}
```

Response `201`:

```jsonc
{
  "sessionId": "s_m4k2x9_a1b2c3d4",
  "voice": {
    "provider": "openai-realtime",          // or "mock" when no key is configured
    "clientSecret": "ek_...",               // ephemeral, "" for mock
    "callsUrl": "https://api.openai.com/v1/realtime/calls",
    "model": "gpt-realtime",
    "expiresAt": 1765540600000              // epoch ms
  }
}
```

`voice.provider === "mock"` means the server has no voice key: the widget must
use its offline mock provider. Starting a session never fails for lack of a
voice key. If the key is set but minting fails, the response is still `201`
with `provider: "mock"` and a `voiceError` string next to `voice`.

This creates `data/sessions/<sessionId>/meta.json` with status `started`.

### `POST /v1/voice/token` — mint a voice token only

For a widget that already has a session id (reconnect after a drop).

Request: `{ "sessionId"?: string }` (optional, for logging). Response `200`: a
`voice` object as above. With no `OPENAI_API_KEY`: `501`
`{ "error": "Voice is not configured on this server (OPENAI_API_KEY unset). Use the mock provider." }`.
Upstream failure: `502`.

### `POST /v1/sessions/:id/checkpoint` — save progress (optional)

Send every ~15 s during the session and on `pagehide` (with `keepalive: true`
or `navigator.sendBeacon`, which sends `text/plain`: the API accepts any
content type here and parses the body as JSON). Same shape as the final
result, every field optional; each call replaces the previous checkpoint.

```jsonc
{ "projectId": "acme", "transcript": [...], "tasks": [...], "interactions": [...], "signals": [...], "durationMs": 61000 }
```

Response `204`. If no final result arrives within `Z2D_ABANDON_AFTER_MS`
(default 10 min) after the last checkpoint, the server finalises the session
from the checkpoint with `finished: false` and processes it as usual, so a
closed tab still produces a result.

### `POST /v1/sessions/:id/audio` — upload the user's mic recording

Body: raw bytes (`Content-Type: audio/webm` or `audio/mp4`), up to 50 MB.
Stored as `audio.webm` (or `audio.mp4`). Add `?append=1` to append a chunk
instead of replacing: MediaRecorder timeslice chunks concatenate into one
valid file, so the engine can stream chunks during the session. Response `204`.

Audio does not trigger processing. With `Z2D_DELETE_RAW_AFTER_PROCESSING=1`,
send it before `/result`: after that it is discarded (`204`) and deleted with
the other raw files on processing.

### `POST /v1/sessions/:id/result` — finalise

Body: the engine's `SessionResult` (`packages/widget/src/session/result.ts`),
up to 10 MB:

```jsonc
{
  "sessionId": "s_m4k2x9_a1b2c3d4",   // must equal :id
  "projectId": "acme",
  "studyId": "export-v2",
  "provider": "openai-realtime",
  "startedAt": 1765540000000,         // epoch ms; all other times are ms since this
  "durationMs": 184000,
  "finished": true,
  "pageUrl": "https://app.acme.com/reports",
  "transcript": [ { "speaker": "agent" | "user", "text": "...", "at": 1200, "final": true } ],
  "tasks": [ { "taskId": "export", "outcome": "completed" | "stuck" | "abandoned",
               "ease": 5 /* 1..7 or null */, "startedAt": 30000, "endedAt": 95000, "nudges": 0 } ],
  "interactions": [ { "type": "click" | "hover" | "page", "at": 31000, "target": "\"Export\"", "path": "/reports" } ],
  "signals": [ { "kind": "rage-click" | "repeated-hover", "text": "hovered \"Export\" 3x without clicking", "at": 40000 } ]
}
```

Response `202` `{ "sessionId": "...", "status": "finalized" }`. Processing runs
in the background. Idempotent: posting again overwrites the files and
reprocesses. A session id the server has not seen is accepted (folder created)
so an upload after a server restart is not lost.

### `GET /v1/sessions/:id`

Response `200` `{ "meta": Meta, "result": Result | null }` (`result` is null
until processed). `404` if unknown.

### `GET /v1/sessions/:id/raw`

The raw data as stored, for the company:

```jsonc
{ "meta": Meta, "tasks": TaskResult[], "interactions": Interaction[], "transcript": TranscriptEntry[], "signals": Signal[] }
```

`404` for an unknown session, or when there is no raw data: either nothing
has been uploaded yet, or it was deleted with
`Z2D_DELETE_RAW_AFTER_PROCESSING=1`. Works on Node and on the Worker.

### `GET /v1/sessions/:id/audio`

Streams the recording. `404` if none, or after processing when
`Z2D_DELETE_RAW_AFTER_PROCESSING=1` deleted it.

### `GET /v1/projects/:projectId/sessions`

For the live results view. Newest first, optional `?studyId=`. Response `200`:

```jsonc
{ "sessions": [ {
  "sessionId": "s_…", "createdAt": 1765540000000, "status": "processed",
  "mode": "voice", "profile": { "role": "PM" } /* or null */,
  "finished": true, "durationMs": 120000,
  "tasks": [ { "taskId": "t1", "prompt": "Find a report", "outcome": "stuck", "ease": 2 } ],  // [] until processed
  "summary": "0 of 1 task completed, 1 stuck. …"                                              // null until processed
} ] }
```

### `GET /v1/projects/:projectId/study` — study config for the widget

What the widget shows and the agent asks: the shape of `SessionConfig` minus
`projectId`. Read from `data/projects/<projectId>/study.json`; project `demo`
is seeded on start if missing. `404` if the project has no study.

```jsonc
{
  "studyId": "demo-reports",
  "reward": "€20 credit",
  "feature": "Reports",                 // optional
  "tasks": [
    { "id": "find-report", "prompt": "Find last month's sales report." },
    { "id": "export-csv", "prompt": "Export that report as a CSV file.", "success": { "clicked": "Export" } }
  ]
}
```

Pass `studyId` and `tasks` (with `success`) straight into `POST /v1/sessions`.

### `GET /health`

`{ "ok": true, "voice": "openai-realtime" | "mock", "summarizer": "mock", "notifier": ["outbox", "webhook"?], "deleteRaw": false }`.

## Success checks (false success)

A task may carry `success` in the start request. A user who pressed *Complete*
but whose interaction log never satisfies the check during the task window is
reported as `false-success`. Supported checks (all given fields must match):

| field | matches when, between the task's `startedAt` and `endedAt` |
| --- | --- |
| `path` | a `page` interaction's path (or a click's `path`) contains this string |
| `clicked` | a `click` interaction's `target` contains this string (case-insensitive) |

Without a `success` check a *Complete* is reported as `completed` with
`verified: null`.

## Folder layout ("the database")

```
apps/api/data/                      # Z2D_DATA_DIR; gitignored
  projects/<projectId>/study.json   # study config (GET /v1/projects/:pid/study); demo seeded
  sessions/<sessionId>/
    meta.json          # Meta, below                          (always kept)
    result.json        # Result, written by processing        (always kept)
    study.json         # tasks/reward as sent to POST /v1/sessions   ┐ raw: kept by default;
    checkpoint.json    # latest checkpoint (optional)                │ deleted right after
    transcript.json    # TranscriptEntry[]                           │ result.json is written
    interactions.json  # Interaction[]                               │ when
    signals.json       # Signal[]                                    │ Z2D_DELETE_RAW_AFTER_
    tasks.json         # TaskResult[] joined with the task prompt    │ PROCESSING=1
    audio.webm         # user's mic (or audio.mp4)                   ┘
  outbox/<sessionId>.json   # what the mock notifier "sent" to the company
```

`Meta`:

```jsonc
{
  "sessionId": "...", "projectId": "acme", "studyId": "export-v2",
  "status": "started" | "finalized" | "processed" | "failed",
  "createdAt": 1765540000000, "updatedAt": ..., "finalizedAt": ..., "processedAt": ...,
  "userAgent": "Mozilla/5.0 ...", "origin": "https://app.acme.com", "pageUrl": "...",
  "consent": { "given": true, "at": 1765540000000 },
  "mode": "voice", "profile": { "age": "25-34", "role": "PM" }, "purgedAt": 1765540200001,
  "voiceProvider": "openai-realtime", "provider": "openai-realtime",
  "startedAt": 1765540000000, "durationMs": 184000, "finished": true,
  "abandoned": false, "hasAudio": true, "error": null
}
```

`Result` (`result.json`, also the notification payload's `result`):

```jsonc
{
  "sessionId": "...", "projectId": "acme", "studyId": "export-v2",
  "processedAt": 1765540200000, "summarizer": "mock",
  "finished": true, "abandoned": false, "durationMs": 184000,
  "tasks": [
    { "taskId": "export", "prompt": "Export last month's report as CSV",
      "outcome": "completed" | "false-success" | "stuck" | "abandoned",
      "reported": "completed",          // what the user pressed
      "verified": true | false | null,  // success check result, null if no check
      "ease": 5, "durationMs": 65000, "nudges": 0,
      "clicks": 7, "pages": ["/reports", "/reports/export"], "longestIdleMs": 12000,
      "signals": ["hovered \"Export\" 3x without clicking"] }
  ],
  "ease": { "mean": 4.5, "ratings": [5, 4] },
  "signals": [ { "kind": "rage-click", "text": "...", "at": 40000, "taskId": "export" } ],
  "quotes": [ { "text": "I expected the export to be under the share menu.", "at": 52000, "taskId": "export" } ],
  "summary": "1 of 2 tasks completed ...",
  "themes": ["navigation"]
}
```

Notification payload (outbox file and `Z2D_WEBHOOK_URL` body; the project's
`notifyUrl` gets the Slack-style body described under `POST /v1/projects`):

```jsonc
{ "event": "session.processed", "sentAt": 1765540200000, "sessionId": "...", "projectId": "acme", "studyId": "export-v2", "result": Result,
  "delivery": { "host": "hooks.slack.com", "ok": true, "status": 200, "at": 1765540200100 } /* only if the project has a notifyUrl */ }
```

## What is mocked

| piece | default (no env) | real (env set) |
| --- | --- | --- |
| database | folder under `data/` (Node) | Workers KV, same key layout (Worker) |
| processing queue | in-process, serial | (pluggable `ProcessingQueue`) |
| summary + quotes | deterministic `MockSummarizer` | none yet: no external AI call (local vs cloud model undecided) |
| raw data | kept in the session folder | `Z2D_DELETE_RAW_AFTER_PROCESSING=1` → deleted after processing |
| notify company | `data/outbox/<id>.json` + log line | `Z2D_WEBHOOK_URL` → also POSTs the payload |
| voice token | `provider: "mock"` / `501` | `OPENAI_API_KEY` → OpenAI Realtime ephemeral key (`Z2D_REALTIME_MODEL`, `Z2D_REALTIME_VOICE`) |

Keys come from env only (`apps/api/.env`, see `apps/api/.env.example`). Never commit `.env`.

## Deploy to Cloudflare (free plan)

One Worker, named `z2d`, serves everything from one origin:
`https://z2d.<your-subdomain>.workers.dev/`.

- `/v1/*` and `/health` go to the API (`apps/api/src/worker.ts`): the same
  routes as `pnpm api`.
- Everything else is static files from `apps/landing/dist`: the landing page,
  the results page, `z2d.js` and `z2d-session.js`.

Data goes to one shared Workers KV namespace, `Z2D`, for all projects and
sessions. Its keys mirror the folder layout: `sessions/<id>/meta.json`,
`sessions/<id>/result.json`, `projects/<id>/study.json`, `outbox/<id>.json`.

Processing runs right after `/result` via `ctx.waitUntil`. A cron trigger
every 10 minutes finalises abandoned sessions. Audio over 20 MB is not stored
(KV value limit), and `meta.audioNote` says so.

Steps (once), from the repo root:

1. Create a free Cloudflare account at https://dash.cloudflare.com/sign-up.
2. Log in:
   ```bash
   npx wrangler login
   ```
3. Create the store, then paste the printed `id` into `apps/api/wrangler.toml`
   in place of `REPLACE_WITH_KV_NAMESPACE_ID`:
   ```bash
   npx wrangler kv namespace create Z2D
   ```
4. Build the site and deploy, now and after every change:
   ```bash
   pnpm run deploy
   ```
   Use `pnpm run deploy`, not `pnpm deploy`: `pnpm deploy` is pnpm's own
   built-in command.

To try it locally without an account, run `pnpm build:site`, then
`pnpm --filter @z2d/api dev:worker` (http://localhost:8787, local KV).

## Try it

```bash
pnpm api
```

```bash
SID=$(curl -s localhost:3003/v1/sessions -H 'content-type: application/json' \
  -d '{"projectId":"acme","studyId":"export-v2","tasks":[{"id":"export","prompt":"Export last month as CSV","success":{"path":"/export/done"}},{"id":"share","prompt":"Share the report with a teammate"}]}' \
  | node -pe 'JSON.parse(require("fs").readFileSync(0)).sessionId')

curl -s localhost:3003/v1/sessions/$SID/result -H 'content-type: application/json' -d '{
  "sessionId":"'$SID'","projectId":"acme","studyId":"export-v2","provider":"mock",
  "startedAt":1765540000000,"durationMs":120000,"finished":true,"pageUrl":"http://localhost/reports",
  "transcript":[
    {"speaker":"agent","text":"How do you usually share reports?","at":2000,"final":true},
    {"speaker":"user","text":"Honestly I never found where export lives, I expected it under the share menu.","at":5000,"final":true}],
  "tasks":[
    {"taskId":"export","outcome":"completed","ease":3,"startedAt":10000,"endedAt":60000,"nudges":1},
    {"taskId":"share","outcome":"stuck","ease":2,"startedAt":62000,"endedAt":110000,"nudges":2}],
  "interactions":[
    {"type":"page","at":0,"target":"/reports","path":"/reports"},
    {"type":"click","at":15000,"target":"\"Share\"","path":"/reports"},
    {"type":"click","at":15300,"target":"\"Share\"","path":"/reports"},
    {"type":"click","at":15600,"target":"\"Share\"","path":"/reports"}],
  "signals":[{"kind":"rage-click","text":"clicked \"Share\" 3x in a row quickly","at":15600}]}'

sleep 1
curl -s localhost:3003/v1/sessions/$SID | node -pe 'JSON.stringify(JSON.parse(require("fs").readFileSync(0)).result, null, 2)'
ls apps/api/data/sessions/$SID apps/api/data/outbox
```

Here `export` comes back as `false-success`: the user pressed Complete but never
reached `/export/done`.
