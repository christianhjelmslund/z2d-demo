# The Bolo snippet

What a company pastes into its site. The landing page's snippet generator builds against this file.

```html
<script>window.z2d=window.z2d||function(){(z2d.q=z2d.q||[]).push(arguments)}</script>
<script src="https://cdn.z2d.dev/z2d.js" async
  data-project="prj_123"
  data-mode="voice"
  data-ask="age,role"
  data-color="#ff5a36"
  data-feature="the new search"
  data-reward="€20 credit"></script>
```

The first line is optional. It queues `z2d(...)` calls made before the script loads, and they're replayed once it has loaded.

## Attributes

All attributes are optional except `data-project`.

| Attribute | Values | Default | Meaning |
|---|---|---|---|
| `data-project` | project id | (required) | From the backend's `POST /v1/projects`. |
| `data-mode` | `voice` \| `clicks` | `voice` | `voice`: a voice conversation plus the click log. `clicks`: no microphone; tasks, buttons, the rating and the click log only. |
| `data-ask` | comma list of `age`, `role` | none | Profile questions shown after consent, before the tasks. Every answer is optional and the step can be skipped. `age` is one of `18–24`, `25–34`, `35–44`, `45–54`, `55+`; `role` is free text, at most 40 characters. Unknown keys are ignored. |
| `data-color` | any CSS colour | Bolo indigo `#5e5ce6` | Brand accent. Tints and readable text colour are derived automatically. |
| `data-feature` | text | none | "Help us improve *the new search*" / "Chat with us about *the new search*". |
| `data-reward` | text | none | "…and get *€20 credit*". Omit for no reward line. |
| `data-api` | URL | `http://localhost:3003` | Backend base URL (docs/api.md). |

Secondary attributes, for testing and tuning:

| Attribute | Values | Default | Meaning |
|---|---|---|---|
| `data-minutes` | number | `10` | "Got *10* minutes?" |
| `data-delay` | ms \| `off` | `1500` | Wait before the invite appears. `off`: only `z2d("show")` opens it. |
| `data-snooze-days` | number | `14` | How long "Not now" hides the invite. |
| `data-demo` | present | off | Demo mode (also `?z2d-demo` in the URL): the launcher is always visible, and nothing is snoozed. |
| `data-engine` | `fake` | real engine | A scripted session with no network (also `?z2d-engine=fake`). |

## JavaScript API

```js
z2d("show")                        // open the invite (respects "Not now")
z2d("show", { force: true })       // open even if snoozed
z2d("hide")                        // close; ends a running session
z2d("theme", { color: "#ff5a36" }) // re-tint live, any CSS colour
z2d("reset")                       // forget "Not now"
```
