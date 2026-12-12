// Wires the pieces from env and starts the server. See docs/api.md.

import { serve } from "@hono/node-server";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createApp, sweepAbandoned } from "./app.js";
import { MultiNotifier, OutboxNotifier, WebhookNotifier, type Notifier } from "./notifier.js";
import { InProcessQueue, Processor } from "./processor.js";
import { SessionStore } from "./store.js";
import { AnthropicSummarizer, MockSummarizer, type Summarizer } from "./summarizer.js";
import { OpenAIRealtimeMinter, type VoiceMinter } from "./voice.js";

const env = process.env;
const here = dirname(fileURLToPath(import.meta.url));
const port = Number(env.PORT ?? 3003);
const dataDir = resolve(env.Z2D_DATA_DIR ?? resolve(here, "../data"));
const abandonAfterMs = Number(env.Z2D_ABANDON_AFTER_MS ?? 10 * 60_000);

const store = new SessionStore(dataDir);
await store.init();

const summarizer: Summarizer = env.ANTHROPIC_API_KEY
  ? new AnthropicSummarizer(env.ANTHROPIC_API_KEY, env.Z2D_SUMMARY_MODEL || undefined)
  : new MockSummarizer();

const notifiers: Notifier[] = [new OutboxNotifier(store)];
if (env.Z2D_WEBHOOK_URL) notifiers.push(new WebhookNotifier(env.Z2D_WEBHOOK_URL));
const notifier = new MultiNotifier(notifiers);

const voice: VoiceMinter | null = env.OPENAI_API_KEY
  ? new OpenAIRealtimeMinter(env.OPENAI_API_KEY, env.Z2D_REALTIME_MODEL || undefined, env.Z2D_REALTIME_VOICE || undefined)
  : null;

const processor = new Processor(store, summarizer, notifier);
const queue = new InProcessQueue((id) => processor.process(id).then(() => undefined));

const app = createApp({
  store,
  queue,
  voice,
  info: { summarizer: summarizer.name, notifier: notifiers.map((n) => n.name) },
});

const sweep = () =>
  sweepAbandoned(store, queue, abandonAfterMs)
    .then((ids) => ids.length && console.log(`[sweep] finalised abandoned sessions: ${ids.join(", ")}`))
    .catch((e) => console.error("[sweep]", e));
await sweep();
setInterval(sweep, Math.min(abandonAfterMs, 60_000)).unref();

serve({ fetch: app.fetch, port }, () => {
  console.log(`z2d api on http://localhost:${port}`);
  console.log(`  data:       ${dataDir}`);
  console.log(`  voice:      ${voice ? voice.provider : "mock (OPENAI_API_KEY unset)"}`);
  console.log(`  summarizer: ${summarizer.name}`);
  console.log(`  notifier:   ${notifier.name}`);
});
