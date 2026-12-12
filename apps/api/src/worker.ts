// Cloudflare Workers entry: the same Hono app as src/main.ts, backed by KV.
// The same Worker serves the landing page and widget files as static assets.
// Processing runs right after finalize via ctx.waitUntil. A cron trigger
// (wrangler.toml) finalises abandoned sessions. Deploy: docs/api.md.

import { createApp, sweepAbandoned } from "./app.js";
import { MultiNotifier, OutboxNotifier, WebhookNotifier, type Notifier } from "./notifier.js";
import { Processor, type ProcessingQueue } from "./processor.js";
import { KvStore, type KVLike } from "./store-kv.js";
import { MockSummarizer } from "./summarizer.js";
import { OpenAIRealtimeMinter } from "./voice.js";

export interface Env {
  Z2D: KVLike;
  /** Static assets (apps/landing/dist); only /v1/* and /health reach this code first. */
  ASSETS?: { fetch(req: Request): Promise<Response> };
  OPENAI_API_KEY?: string;
  Z2D_REALTIME_MODEL?: string;
  Z2D_REALTIME_VOICE?: string;
  Z2D_WEBHOOK_URL?: string;
  Z2D_DELETE_RAW_AFTER_PROCESSING?: string;
  Z2D_ABANDON_AFTER_MS?: string;
}

interface Ctx {
  waitUntil(p: Promise<unknown>): void;
}

let seeded = false;

function wire(env: Env, ctx: Ctx) {
  const store = new KvStore(env.Z2D);
  const notifiers: Notifier[] = [new OutboxNotifier(store)];
  if (env.Z2D_WEBHOOK_URL) notifiers.push(new WebhookNotifier(env.Z2D_WEBHOOK_URL));
  const deleteRaw = env.Z2D_DELETE_RAW_AFTER_PROCESSING === "1";
  const summarizer = new MockSummarizer();
  const processor = new Processor(store, summarizer, new MultiNotifier(notifiers), console.log, { deleteRaw });
  const jobs: Promise<unknown>[] = [];
  const queue: ProcessingQueue = {
    enqueue(id) {
      const job = processor.process(id).catch((e) => console.error(`[process] ${id}`, e));
      jobs.push(job);
      ctx.waitUntil(job);
    },
    idle: () => Promise.all(jobs).then(() => undefined),
  };
  const voice = env.OPENAI_API_KEY
    ? new OpenAIRealtimeMinter(env.OPENAI_API_KEY, env.Z2D_REALTIME_MODEL || undefined, env.Z2D_REALTIME_VOICE || undefined)
    : null;
  return { store, queue, voice, deleteRaw, summarizer, notifiers };
}

export default {
  async fetch(req: Request, env: Env, ctx: Ctx): Promise<Response> {
    const path = new URL(req.url).pathname;
    if (env.ASSETS && !path.startsWith("/v1/") && path !== "/health") return env.ASSETS.fetch(req);
    const w = wire(env, ctx);
    if (!seeded) {
      await w.store.init(); // seeds projects/demo/study.json once per isolate
      seeded = true;
    }
    const app = createApp({
      store: w.store,
      queue: w.queue,
      voice: w.voice,
      deleteRaw: w.deleteRaw,
      info: { runtime: "worker", summarizer: w.summarizer.name, notifier: w.notifiers.map((n) => n.name), deleteRaw: w.deleteRaw },
    });
    return app.fetch(req, env, ctx as never);
  },

  async scheduled(_event: unknown, env: Env, ctx: Ctx): Promise<void> {
    const w = wire(env, ctx);
    await sweepAbandoned(w.store, w.queue, Number(env.Z2D_ABANDON_AFTER_MS ?? 10 * 60_000));
    await w.queue.idle();
  },
};
