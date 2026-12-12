# Bolo — UX research at scale

In-product AI user interviews. A customer pastes one script tag; real users of a
feature get invited, in the moment, to a short voice session with an AI
interviewer that gives them tasks and asks follow-ups. The customer gets
verified task outcomes, transcripts and a synthesis.

**Moat: friction.** Every step between "user sees widget" and "user is talking"
loses people. The whole design optimises one number:

> widget seen → session completed

## Repo layout

```
packages/widget/   the injectable script (builds to dist/z2d.js, one IIFE file)
apps/demo/         stand-in customer site, served by the widget dev server
docs/              plan, decisions
```

Later: `apps/api` (session config, token minting for the voice provider,
results), `apps/dashboard` (customer side). Not in the MVP.

Any existing site can be a demo host without changing its code: run
`apps/inject-proxy` in front of it, and the proxy adds the snippet to every
HTML page, exactly like a customer pasting the tag.

## Install snippet (target)

```html
<script src="https://cdn.z2d.dev/z2d.js" data-project="pk_xxx" async></script>
```

Optional JS API for targeting:

```js
z2d("show", { study: "spanish-player-task" });   // trigger on a specific moment
z2d("identify", { userId, plan: "free" });        // for eligibility + reward
```

## Widget MVP: user flow

1. **Invite**: small, non-blocking card in a corner. One line of value
   ("2 min, get 1 week Premium free") with **Start** and **Not now**.
2. **Consent + mic**: one screen: "You'll talk to an AI. Audio and clicks on
   this page are recorded." Start → browser mic prompt. No sign-up, no email,
   no scheduling.
3. **Session**: compact floating panel the user can drag aside, so the host
   page stays usable.
   - **Interview mode**: the agent talks; a live waveform shows who is speaking.
   - **Task mode**: shows the task text plus **Complete** and **I'm stuck**.
     The agent stays quiet and only nudges after a long silence.
4. **Wrap-up**: a 1–7 ease rating per task, a thank-you, and the reward
   confirmation.

Low-friction rules:
- No new tab, no account, no calendar. Everything happens on the page.
- The panel never blocks the host UI the task is about.
- Not now is honoured: it's remembered locally and the invite isn't shown again
  for N days.
- The script loads lazily: a small loader first, and the session UI, audio and
  recording code only after the user clicks Start.

## Engineering constraints

- **Shadow DOM** for all UI, so host CSS can't break us and our CSS can't leak.
- **No framework in the loader.** Vanilla TS, target loader ≤ 10 KB gzipped.
  The session chunk can be larger.
- One global, `window.z2d`, with a queue stub so calls made before load still
  work (the Mixpanel/Hotjar pattern).
- Never throw into the host page: everything is wrapped and reports to us.
- Respect the host's Content Security Policy (CSP); document the CSP entries
  customers need.
- Mobile web: the invite becomes a bottom sheet and the panel docks to the
  bottom.

## Iterations

| # | Scope | Proves |
|---|---|---|
| **0** | Scaffold *(done)* | builds to one file |
| **1** | Loader + invite card + consent + mic check, fake session (scripted, no AI) | UI feel, embedding on a real site, opt-in rate |
| 2 | Real voice agent (provider TBD) via short-lived token from a tiny API | talking works |
| 3 | Task mode: Complete / I'm stuck, silence nudges | turn-taking solved via UI |
| 4 | rrweb recording + success assertions (DOM or event) | verified outcomes |
| 5 | Results: transcript + replay + per-task outcome table | customer value |

## Open decisions (need answers before iteration 1)

1. **Voice provider** for iteration 2: OpenAI Realtime, Gemini Live, ElevenLabs
   Agents, or LiveKit Agents? This affects the token API shape, not iteration 1.
2. **Visual identity**: neutral (so it adapts to any host), or a recognisable
   Bolo look? A theme-colour override through `data-` attributes either way.
3. **Invite trigger for the MVP**: show on load after N seconds, or only on an
   explicit `z2d("show")` call from the host?
4. **Reward copy**: fixed per project, or configurable per study?
