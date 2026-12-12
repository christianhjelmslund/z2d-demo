// Wires the pieces from env and starts the server. See docs/api.md.

import { serve } from "@hono/node-server";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createApp, sweepAbandoned } from "./app.js";
import { MultiNotifier, OutboxNotifier, ProjectNotifier, WebhookNotifier, type Notifier } from "./notifier.js";
import { InProcessQueue, Processor } from "./processor.js";
import { FsStore } from "./store-fs.js";
import { MockSummarizer, type Summarizer } from "./summarizer.js";
import { OpenAIRealtimeMinter, type VoiceMinter } from "./voice.js";

const env = process.env;
const here = dirname(fileURLToPath(import.meta.url));
const port = Number(env.PORT ?? 3003);
const dataDir = resolve(env.Z2D_DATA_DIR ?? resolve(here, "../data"));
const abandonAfterMs = Number(env.Z2D_ABANDON_AFTER_MS ?? 10 * 60_000);

const store = new FsStore(dataDir);
await store.init();

// Mock only until the local-vs-cloud model decision is made.
const summarizer: Summarizer = new MockSummarizer();

// Order matters: the outbox (last) records the project webhook's delivery outcome.
const notifiers: Notifier[] = [new ProjectNotifier(store, env.Z2D_PUBLIC_URL || "http://localhost:3002")];
if (env.Z2D_WEBHOOK_URL) notifiers.push(new WebhookNotifier(env.Z2D_WEBHOOK_URL));
notifiers.push(new OutboxNotifier(store));
const notifier = new MultiNotifier(notifiers);

const voice: VoiceMinter | null = env.OPENAI_API_KEY
  ? new OpenAIRealtimeMinter(env.OPENAI_API_KEY, env.Z2D_REALTIME_MODEL || undefined, env.Z2D_REALTIME_VOICE || undefined)
  : null;

const deleteRaw = env.Z2D_DELETE_RAW_AFTER_PROCESSING === "1";
const processor = new Processor(store, summarizer, notifier, console.log, { deleteRaw });
const queue = new InProcessQueue((id) => processor.process(id).then(() => undefined));

const app = createApp({
  store,
  queue,
  voice,
  deleteRaw,
  info: { summarizer: summarizer.name, notifier: notifiers.map((n) => n.name), deleteRaw },
});

const sweep = () =>
  sweepAbandoned(store, queue, abandonAfterMs)
    .then((ids) => ids.length && console.log(`[sweep] finalised abandoned sessions: ${ids.join(", ")}`))
    .catch((e) => console.error("[sweep]", e));
await sweep();
setInterval(sweep, Math.min(abandonAfterMs, 60_000)).unref();

serve({ fetch: app.fetch, port }, () => {
  console.log(`Bolo API on http://localhost:${port}`);
  console.log(`  data:       ${dataDir}`);
  console.log(`  voice:      ${voice ? voice.provider : "mock (OPENAI_API_KEY unset)"}`);
  console.log(`  summarizer: ${summarizer.name}`);
  console.log(`  notifier:   ${notifier.name}`);
  console.log(`  raw files:  ${deleteRaw ? "deleted after processing" : "kept (Z2D_DELETE_RAW_AFTER_PROCESSING=1 to delete)"}`);
});
