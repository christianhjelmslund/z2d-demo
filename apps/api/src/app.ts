// HTTP routes. Contract: docs/api.md.

import { Hono } from "hono";
import type { Context } from "hono";
import { cors } from "hono/cors";
import type { ProcessingQueue } from "./processor.js";
import { ID_RE, randomHex, SessionStore } from "./store.js";
import type { Consent, Meta, Mode, Result, SessionUpload, Study, StudyTask, TaskResultIn } from "./types.js";
import { MOCK_VOICE, type VoiceMinter } from "./voice.js";

export interface AppDeps {
  store: SessionStore;
  queue: ProcessingQueue;
  voice: VoiceMinter | null;
  info?: Record<string, unknown>;
  log?: (msg: string) => void;
  /** Mirrors Z2D_DELETE_RAW_AFTER_PROCESSING: late audio is then discarded. */
  deleteRaw?: boolean;
}

const MAX_JSON = 10 * 1024 * 1024;
const MAX_AUDIO = 50 * 1024 * 1024;

class HttpError extends Error {
  constructor(
    readonly status: 400 | 404 | 413 | 501 | 502,
    message: string,
  ) {
    super(message);
  }
}

export function createApp(deps: AppDeps) {
  const { store, queue } = deps;
  const log = deps.log ?? console.log;
  const app = new Hono();

  // Private Network Access: lets a public HTTPS page (e.g. https://peareasy.github.io)
  // call this API on localhost. Chrome asks in the preflight; we opt in.
  app.use("*", async (c, next) => {
    await next();
    if (c.req.method === "OPTIONS" && c.req.header("access-control-request-private-network") === "true") {
      c.res.headers.set("Access-Control-Allow-Private-Network", "true");
    }
  });
  // "*" covers local dev origins and https://peareasy.github.io; no cookies are used.
  app.use("*", cors({ origin: "*", allowMethods: ["GET", "POST", "OPTIONS"], allowHeaders: ["content-type"] }));

  app.onError((err, c) => {
    if (err instanceof HttpError) return c.json({ error: err.message }, err.status);
    log(`[api] ${c.req.method} ${c.req.path} failed: ${err.stack ?? err}`);
    return c.json({ error: "Internal error" }, 500);
  });
  app.notFound((c) => c.json({ error: `No route for ${c.req.method} ${c.req.path}` }, 404));

  app.get("/health", (c) =>
    c.json({ ok: true, voice: deps.voice?.provider ?? "mock", ...deps.info }),
  );

  // Start a session: creates the folder, returns a voice token (or "mock").
  app.post("/v1/sessions", async (c) => {
    const body = await readJson<Record<string, unknown>>(c);
    const projectId = requireId(body.projectId, "projectId");
    const studyId = optionalId(body.studyId, "studyId");
    const tasks = parseTasks(body.tasks);
    const now = Date.now();
    const sessionId = SessionStore.newId();
    const consent = parseConsent(body.consent, now);

    let voice = MOCK_VOICE;
    let voiceError: string | undefined;
    if (deps.voice) {
      try {
        voice = await deps.voice.mint({ sessionId });
      } catch (e) {
        voiceError = (e as Error).message;
        log(`[voice] mint failed for ${sessionId}: ${voiceError}`);
      }
    }

    const study: Study = { tasks, reward: typeof body.reward === "string" ? body.reward : undefined };
    await store.writeJson(sessionId, "study.json", study);
    await store.updateMeta(sessionId, {
      projectId,
      studyId,
      status: "started",
      createdAt: now,
      userAgent: c.req.header("user-agent"),
      origin: c.req.header("origin"),
      pageUrl: cleanUrl(typeof body.pageUrl === "string" ? body.pageUrl : c.req.header("referer")),
      consent,
      mode: parseMode(body.mode),
      profile: parseProfile(body.profile),
      voiceProvider: voice.provider,
    });
    log(`[api] session ${sessionId} started (${projectId}${studyId ? "/" + studyId : ""}, voice ${voice.provider})`);
    return c.json({ sessionId, voice, ...(voiceError ? { voiceError } : {}) }, 201);
  });

  app.post("/v1/voice/token", async (c) => {
    if (!deps.voice) {
      throw new HttpError(501, "Voice is not configured on this server (OPENAI_API_KEY unset). Use the mock provider.");
    }
    const body = await readJson<{ sessionId?: string }>(c, true);
    try {
      return c.json(await deps.voice.mint({ sessionId: body?.sessionId }));
    } catch (e) {
      throw new HttpError(502, `Could not get a voice token: ${(e as Error).message}`);
    }
  });

  app.post("/v1/sessions/:id/checkpoint", async (c) => {
    const id = requireId(c.req.param("id"), "session id");
    // sendBeacon posts text/plain, so parse the raw text whatever the type.
    const body = parseJsonText<Partial<SessionUpload>>(await readText(c));
    const meta = await store.getMeta(id);
    const projectId = meta?.projectId ?? requireId(body.projectId, "projectId");
    if (meta && (meta.status === "processed" || meta.status === "finalized")) return c.body(null, 204);
    await store.writeJson(id, "checkpoint.json", { ...body, sessionId: id, projectId });
    await store.updateMeta(id, { projectId, checkpointAt: Date.now() });
    return c.body(null, 204);
  });

  app.post("/v1/sessions/:id/audio", async (c) => {
    const id = requireId(c.req.param("id"), "session id");
    const meta = await store.getMeta(id);
    if (!meta) throw new HttpError(404, `Unknown session ${id}. Start it with POST /v1/sessions first.`);
    if (deps.deleteRaw && meta.status !== "started") {
      // Raw files are purged after processing; audio that arrives after the result is not kept.
      log(`[api] ${id}: audio after finalize discarded`);
      return c.body(null, 204);
    }
    const bytes = new Uint8Array(await c.req.arrayBuffer());
    if (bytes.byteLength > MAX_AUDIO) throw new HttpError(413, "Audio is larger than 50 MB.");
    if (!bytes.byteLength) throw new HttpError(400, "Empty audio body.");
    const append = c.req.query("append") === "1";
    const name = await store.writeAudio(id, bytes, c.req.header("content-type") ?? "audio/webm", append);
    if (!name) {
      const audioNote = "Audio not stored: over the 20 MB limit of the hosted store.";
      await store.updateMeta(id, { projectId: meta.projectId, audioNote });
      log(`[api] ${id}: ${audioNote}`);
      return c.body(null, 204);
    }
    await store.updateMeta(id, { projectId: meta.projectId, hasAudio: true });
    log(`[api] ${id}: ${append ? "appended" : "stored"} ${bytes.byteLength} bytes to ${name}`);
    return c.body(null, 204);
  });

  app.post("/v1/sessions/:id/result", async (c) => {
    const id = requireId(c.req.param("id"), "session id");
    const body = await readJson<SessionUpload>(c);
    if (body.sessionId !== undefined && body.sessionId !== id) {
      throw new HttpError(400, `Body sessionId "${body.sessionId}" does not match the URL (${id}).`);
    }
    await finalizeSession(store, id, body, { abandoned: false, userAgent: c.req.header("user-agent") });
    queue.enqueue(id);
    return c.json({ sessionId: id, status: "finalized" }, 202);
  });

  app.get("/v1/sessions/:id", async (c) => {
    const id = requireId(c.req.param("id"), "session id");
    const meta = await store.getMeta(id);
    if (!meta) throw new HttpError(404, `Unknown session ${id}.`);
    return c.json({ meta, result: await store.readJson(id, "result.json") });
  });

  // Raw data as stored, for the company. 404 once purged (Z2D_DELETE_RAW_AFTER_PROCESSING=1).
  app.get("/v1/sessions/:id/raw", async (c) => {
    const id = requireId(c.req.param("id"), "session id");
    const meta = await store.getMeta(id);
    if (!meta) throw new HttpError(404, `Unknown session ${id}.`);
    const [tasks, interactions, transcript, signals] = await Promise.all(
      ["tasks.json", "interactions.json", "transcript.json", "signals.json"].map((f) => store.readJson<unknown[]>(id, f)),
    );
    if (!tasks && !interactions && !transcript && !signals) {
      throw new HttpError(404, `No raw data for session ${id} (not uploaded yet, or deleted after processing).`);
    }
    return c.json({ meta, tasks: tasks ?? [], interactions: interactions ?? [], transcript: transcript ?? [], signals: signals ?? [] });
  });

  app.get("/v1/sessions/:id/audio", async (c) => {
    const id = requireId(c.req.param("id"), "session id");
    const audio = await store.openAudio(id);
    if (!audio) throw new HttpError(404, `No audio for session ${id}.`);
    return new Response(audio.body, { headers: { "content-type": audio.type, "content-length": String(audio.size) } });
  });

  app.post("/v1/projects", async (c) => {
    const body = await readJson<Record<string, unknown>>(c);
    const feature = str(body.feature, "feature", 100, true)!;
    const mode = parseMode(body.mode) ?? "voice";
    if (body.mode !== undefined && parseMode(body.mode) === undefined) throw new HttpError(400, 'mode must be "voice" or "clicks".');
    const ask = body.ask === undefined ? [] : body.ask;
    if (!Array.isArray(ask) || ask.length > 10 || ask.some((a) => typeof a !== "string" || !/^[a-z][a-z0-9_-]{0,30}$/i.test(a))) {
      throw new HttpError(400, "ask must be a list of up to 10 short field names, e.g. [\"age\", \"role\"].");
    }
    const notifyUrl = str(body.notifyUrl, "notifyUrl", 500);
    if (notifyUrl && !/^https:\/\/[^\s/]+/i.test(notifyUrl)) throw new HttpError(400, "notifyUrl must be an https:// URL.");
    const color = str(body.color, "color", 32);
    if (color && !/^#[0-9a-f]{3,8}$/i.test(color)) throw new HttpError(400, "color must be a hex colour like #5b5bd6.");
    if (!Array.isArray(body.tasks) || body.tasks.length < 1 || body.tasks.length > 10) {
      throw new HttpError(400, "tasks must be a list of 1 to 10 { prompt } objects.");
    }
    const tasks = body.tasks.map((t: unknown, i: number) => ({
      id: `t${i + 1}`,
      prompt: str((t as Record<string, unknown> | null)?.prompt, `tasks[${i}].prompt`, 300, true)!,
    }));
    const projectId = `p_${randomHex(5)}`;
    const studyId = `st_${Date.now().toString(36)}`;
    await store.writeProjectStudy(projectId, {
      studyId,
      feature,
      mode,
      ask: ask as string[],
      reward: str(body.reward, "reward", 60),
      color,
      notifyUrl,
      createdAt: Date.now(),
      tasks,
    });
    log(`[api] project ${projectId} created (${feature}, ${mode}, ${tasks.length} tasks)`);
    return c.json({ projectId, studyId }, 201);
  });

  app.get("/v1/projects/:projectId/study", async (c) => {
    const projectId = requireId(c.req.param("projectId"), "projectId");
    const study = await store.getProjectStudy(projectId);
    if (!study) throw new HttpError(404, `No study configured for project ${projectId}.`);
    const { notifyUrl, ...pub } = study;
    return c.json({ ...pub, notify: !!notifyUrl });
  });

  app.get("/v1/projects/:projectId/sessions", async (c) => {
    const projectId = requireId(c.req.param("projectId"), "projectId");
    const studyId = c.req.query("studyId");
    const metas = (await store.listMetas()).filter(
      (m) => m.projectId === projectId && (!studyId || m.studyId === studyId),
    );
    // Live results view: one compact row per session, newest first.
    const sessions = await Promise.all(
      metas.map(async (m) => {
        const r = await store.readJson<Result>(m.sessionId, "result.json").catch(() => null);
        return {
          sessionId: m.sessionId,
          createdAt: m.createdAt,
          status: m.status,
          mode: m.mode ?? "voice",
          profile: m.profile ?? null,
          finished: m.finished ?? null,
          durationMs: m.durationMs ?? null,
          tasks: (r?.tasks ?? []).map((t) => ({ taskId: t.taskId, prompt: t.prompt, outcome: t.outcome, ease: t.ease })),
          summary: r?.summary ?? null,
        };
      }),
    );
    return c.json({ sessions });
  });

  return app;
}

/** Writes the per-concern files and marks the session finalized. Used by /result and the abandon sweep. */
export async function finalizeSession(
  store: SessionStore,
  id: string,
  body: Partial<SessionUpload>,
  opts: { abandoned: boolean; userAgent?: string },
): Promise<Meta> {
  const existing = await store.getMeta(id);
  const projectId = existing?.projectId ?? requireId(body.projectId, "projectId");
  if (existing && body.projectId && body.projectId !== projectId) {
    throw new HttpError(400, `Session ${id} belongs to project "${projectId}", not "${body.projectId}".`);
  }
  const study = await store.readJson<Study>(id, "study.json");
  const prompts = new Map((study?.tasks ?? []).map((t) => [t.id, t.prompt]));
  const tasks = arr<TaskResultIn>(body.tasks).map((t) => ({ ...t, prompt: prompts.get(t.taskId) }));

  await Promise.all([
    store.writeJson(id, "transcript.json", arr(body.transcript)),
    store.writeJson(id, "interactions.json", arr(body.interactions)),
    store.writeJson(id, "signals.json", arr(body.signals)),
    store.writeJson(id, "tasks.json", tasks),
  ]);
  const now = Date.now();
  return store.updateMeta(id, {
    projectId,
    studyId: existing?.studyId ?? optionalId(body.studyId, "studyId"),
    status: "finalized",
    finalizedAt: now,
    provider: typeof body.provider === "string" ? body.provider : undefined,
    startedAt: num(body.startedAt),
    durationMs: num(body.durationMs),
    finished: opts.abandoned ? false : body.finished === true,
    pageUrl: cleanUrl(typeof body.pageUrl === "string" && body.pageUrl ? body.pageUrl : undefined),
    abandoned: opts.abandoned,
    mode: existing?.mode ?? parseMode((body as Record<string, unknown>).mode),
    profile: existing?.profile ?? parseProfile((body as Record<string, unknown>).profile),
    userAgent: existing?.userAgent ?? opts.userAgent,
    consent: existing?.consent ?? { given: true, at: now },
  });
}

/** Finalise sessions whose tab went away: checkpoint, no result, quiet for `afterMs`. */
export async function sweepAbandoned(store: SessionStore, queue: ProcessingQueue, afterMs: number, now = Date.now()): Promise<string[]> {
  const swept: string[] = [];
  for (const meta of await store.listMetas()) {
    if (meta.status !== "started" || !meta.checkpointAt || now - meta.checkpointAt < afterMs) continue;
    const cp = await store.readJson<Partial<SessionUpload>>(meta.sessionId, "checkpoint.json");
    if (!cp) continue;
    await finalizeSession(store, meta.sessionId, cp, { abandoned: true });
    queue.enqueue(meta.sessionId);
    swept.push(meta.sessionId);
  }
  return swept;
}

// --- helpers -----------------------------------------------------------------

async function readText(c: Context): Promise<string> {
  const len = Number(c.req.header("content-length") ?? 0);
  if (len > MAX_JSON) throw new HttpError(413, "Body is larger than 10 MB.");
  const text = await c.req.text();
  if (text.length > MAX_JSON) throw new HttpError(413, "Body is larger than 10 MB.");
  return text;
}

function parseJsonText<T>(text: string, optional = false): T {
  if (!text.trim()) {
    if (optional) return {} as T;
    throw new HttpError(400, "Expected a JSON body.");
  }
  try {
    const v = JSON.parse(text);
    if (!v || typeof v !== "object" || Array.isArray(v)) throw new Error();
    return v as T;
  } catch {
    throw new HttpError(400, "Body is not a JSON object.");
  }
}

async function readJson<T>(c: Context, optional = false): Promise<T> {
  return parseJsonText<T>(await readText(c), optional);
}

function requireId(v: unknown, field: string): string {
  if (typeof v !== "string" || !ID_RE.test(v)) throw new HttpError(400, `${field} is required and must match [A-Za-z0-9_-]{1,80}.`);
  return v;
}

function optionalId(v: unknown, field: string): string | undefined {
  return v === undefined || v === null || v === "" ? undefined : requireId(v, field);
}

function parseTasks(v: unknown): StudyTask[] {
  if (v === undefined) return [];
  if (!Array.isArray(v)) throw new HttpError(400, "tasks must be an array.");
  return v.map((t, i) => {
    if (!t || typeof t.id !== "string" || typeof t.prompt !== "string") {
      throw new HttpError(400, `tasks[${i}] needs a string id and prompt.`);
    }
    const s = t.success;
    const success =
      s && typeof s === "object"
        ? {
            path: typeof s.path === "string" ? s.path : undefined,
            clicked: typeof s.clicked === "string" ? s.clicked : undefined,
          }
        : undefined;
    return { id: t.id, prompt: t.prompt, ...(success ? { success } : {}) };
  });
}

function parseConsent(v: unknown, now: number): Consent {
  if (v && typeof v === "object") {
    const o = v as Record<string, unknown>;
    return {
      given: o.given !== false,
      at: typeof o.at === "number" ? o.at : now,
      ...(typeof o.text === "string" ? { text: o.text } : {}),
    };
  }
  return { given: true, at: now };
}

function str(v: unknown, field: string, max: number, required = false): string | undefined {
  if (v === undefined || v === null || v === "") {
    if (required) throw new HttpError(400, `${field} is required.`);
    return undefined;
  }
  if (typeof v !== "string" || !v.trim() || v.length > max) throw new HttpError(400, `${field} must be text of at most ${max} characters.`);
  return v.trim();
}

function parseMode(v: unknown): Mode | undefined {
  return v === "voice" || v === "clicks" ? v : undefined;
}

/** Up to 10 short string answers; anything else is dropped. */
function parseProfile(v: unknown): Record<string, string> | undefined {
  if (!v || typeof v !== "object" || Array.isArray(v)) return undefined;
  const out: Record<string, string> = {};
  for (const [k, val] of Object.entries(v).slice(0, 10)) {
    if (/^[a-z][a-z0-9_-]{0,30}$/i.test(k) && typeof val === "string" && val.trim()) out[k] = val.trim().slice(0, 80);
  }
  return Object.keys(out).length ? out : undefined;
}

/** Drop query and fragment: they can carry personal data. */
function cleanUrl(u: string | undefined): string | undefined {
  if (!u) return undefined;
  try {
    const url = new URL(u);
    return url.origin + url.pathname;
  } catch {
    return undefined;
  }
}

function arr<T>(v: unknown): T[] {
  return Array.isArray(v) ? (v as T[]) : [];
}

function num(v: unknown): number | undefined {
  return typeof v === "number" && Number.isFinite(v) ? v : undefined;
}
