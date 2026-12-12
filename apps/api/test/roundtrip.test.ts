import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createApp, sweepAbandoned } from "../src/app.js";
import { MultiNotifier, OutboxNotifier, ProjectNotifier } from "../src/notifier.js";
import { InProcessQueue, Processor } from "../src/processor.js";
import { SessionStore } from "../src/store.js";
import { FsStore } from "../src/store-fs.js";
import { KvStore, MemoryKV } from "../src/store-kv.js";
import { MockSummarizer } from "../src/summarizer.js";
import type { Result } from "../src/types.js";
import type { VoiceMinter } from "../src/voice.js";

let dataDir: string;
let store: SessionStore;
let queue: InProcessQueue;
const logs: string[] = [];

let deleteRaw = false;

function makeApp(voice: VoiceMinter | null = null) {
  return createApp({ store, queue, voice, deleteRaw, log: (m) => logs.push(m) });
}

/** Wires processor + queue; deleteRaw mirrors Z2D_DELETE_RAW_AFTER_PROCESSING=1. */
function setup(del: boolean) {
  deleteRaw = del;
  const log = (m: string) => logs.push(m);
  const processor = new Processor(store, new MockSummarizer(), new MultiNotifier([new OutboxNotifier(store, log)]), log, { deleteRaw: del });
  queue = new InProcessQueue((id) => processor.process(id).then(() => undefined));
}

beforeEach(async () => {
  dataDir = await mkdtemp(join(tmpdir(), "z2d-api-"));
  store = new FsStore(dataDir);
  await store.init();
  setup(false);
  logs.length = 0;
});

afterEach(async () => {
  await rm(dataDir, { recursive: true, force: true });
});

const json = (body: unknown) => ({
  method: "POST",
  headers: { "content-type": "application/json", "user-agent": "vitest" },
  body: JSON.stringify(body),
});

const study = {
  projectId: "acme",
  studyId: "export-v2",
  reward: "€20 credit",
  tasks: [
    { id: "export", prompt: "Export last month as CSV", success: { path: "/export/done" } },
    { id: "share", prompt: "Share the report with a teammate" },
    { id: "filter", prompt: "Filter to EU customers", success: { clicked: "Apply filter" } },
  ],
};

function upload(sessionId: string) {
  return {
    sessionId,
    projectId: "acme",
    studyId: "export-v2",
    provider: "mock",
    startedAt: 1_765_540_000_000,
    durationMs: 200_000,
    finished: true,
    pageUrl: "http://localhost/reports?token=secret",
    transcript: [
      { speaker: "agent", text: "How do you usually share reports?", at: 2000, final: true },
      { speaker: "user", text: "Honestly I never found where export lives, I expected it under the share menu.", at: 5000, final: true },
      { speaker: "user", text: "ok", at: 6000, final: true },
      { speaker: "user", text: "This part was easy and quick, I like the filter panel.", at: 150_000, final: true },
      { speaker: "user", text: "partial words", at: 151_000, final: false },
    ],
    tasks: [
      { taskId: "export", outcome: "completed", ease: 3, startedAt: 10_000, endedAt: 60_000, nudges: 1 },
      { taskId: "share", outcome: "stuck", ease: 2, startedAt: 62_000, endedAt: 110_000, nudges: 2 },
      { taskId: "filter", outcome: "completed", ease: 6, startedAt: 120_000, endedAt: 180_000, nudges: 0 },
    ],
    interactions: [
      { type: "page", at: 0, target: "/reports", path: "/reports" },
      { type: "click", at: 15_000, target: '"Share"', path: "/reports" },
      { type: "click", at: 15_300, target: '"Share"', path: "/reports" },
      { type: "click", at: 15_600, target: '"Share"', path: "/reports" },
      { type: "page", at: 125_000, target: "/reports/filters", path: "/reports/filters" },
      { type: "click", at: 130_000, target: '"Apply filter"', path: "/reports/filters" },
    ],
    signals: [{ kind: "rage-click", text: 'clicked "Share" 3x in a row quickly', at: 15_600 }],
  };
}

describe("ingest → process → result", () => {
  it("stores the session folder, writes result.json and an outbox entry", async () => {
    const app = makeApp();

    const start = await app.request(
      "/v1/sessions",
      json({ ...study, mode: "voice", profile: { age: "25-34", role: "PM" }, pageUrl: "https://app.test/reports?email=a@b.c" }),
    );
    expect(start.status).toBe(201);
    const { sessionId, voice } = (await start.json()) as { sessionId: string; voice: { provider: string } };
    expect(sessionId).toMatch(/^s_/);
    expect(voice.provider).toBe("mock");

    const audio = await app.request(`/v1/sessions/${sessionId}/audio`, {
      method: "POST",
      headers: { "content-type": "audio/webm" },
      body: new Uint8Array([1, 2, 3]),
    });
    expect(audio.status).toBe(204);
    await app.request(`/v1/sessions/${sessionId}/audio?append=1`, {
      method: "POST",
      headers: { "content-type": "audio/webm" },
      body: new Uint8Array([4, 5]),
    });

    const fin = await app.request(`/v1/sessions/${sessionId}/result`, json(upload(sessionId)));
    expect(fin.status).toBe(202);
    await queue.idle();

    // Default: raw files are kept next to the result.
    const dir = join(dataDir, "sessions", sessionId);
    expect((await readdir(dir)).sort()).toEqual(
      ["audio.webm", "interactions.json", "meta.json", "result.json", "signals.json", "study.json", "tasks.json", "transcript.json"].sort(),
    );
    const audioGet = await app.request(`/v1/sessions/${sessionId}/audio`);
    expect([...new Uint8Array(await audioGet.arrayBuffer())]).toEqual([1, 2, 3, 4, 5]);

    const result = JSON.parse(await readFile(join(dir, "result.json"), "utf8")) as Result;
    expect(JSON.stringify(result)).not.toContain("How do you usually share reports?"); // no agent lines / transcript
    expect(result.tasks[0].prompt).toBe("Export last month as CSV");
    expect(result.tasks.map((t) => [t.taskId, t.outcome, t.verified])).toEqual([
      ["export", "false-success", false],
      ["share", "stuck", null],
      ["filter", "completed", true],
    ]);
    expect(result.ease).toEqual({ mean: 3.7, ratings: [3, 2, 6] });
    expect(result.tasks[0].clicks).toBe(3);
    expect(result.tasks[0].signals).toEqual(['clicked "Share" 3x in a row quickly']);
    expect(result.tasks[2].pages).toEqual(["/reports/filters"]);
    expect(result.signals[0].taskId).toBe("export");
    expect(result.quotes.map((q) => q.text)).toEqual([
      "Honestly I never found where export lives, I expected it under the share menu.",
      "This part was easy and quick, I like the filter panel.",
    ]);
    expect(result.quotes[1].taskId).toBe("filter");
    expect(result.summary).toContain("1 of 3 tasks completed");
    expect(result.summary).toContain("false success");
    expect(result.summarizer).toBe("mock");

    const outbox = JSON.parse(await readFile(join(dataDir, "outbox", `${sessionId}.json`), "utf8"));
    expect(outbox).toMatchObject({ event: "session.processed", sessionId, projectId: "acme", studyId: "export-v2" });
    expect(outbox.result.summary).toBe(result.summary);

    const got = await app.request(`/v1/sessions/${sessionId}`);
    const { meta, result: r2 } = (await got.json()) as { meta: Record<string, unknown>; result: Result };
    expect(meta).toMatchObject({
      status: "processed",
      projectId: "acme",
      userAgent: "vitest",
      finished: true,
      mode: "voice",
      profile: { age: "25-34", role: "PM" },
      pageUrl: "http://localhost/reports", // result overrides start; query always stripped
    });
    expect(meta.purgedAt).toBeUndefined();
    expect(meta.consent).toMatchObject({ given: true });
    expect(r2.sessionId).toBe(sessionId);

    const list = await app.request("/v1/projects/acme/sessions");
    expect(((await list.json()) as { sessions: unknown[] }).sessions).toHaveLength(1);
    const other = await app.request("/v1/projects/other/sessions");
    expect(((await other.json()) as { sessions: unknown[] }).sessions).toHaveLength(0);

  });

  it("with Z2D_DELETE_RAW_AFTER_PROCESSING=1 keeps only meta.json and result.json", async () => {
    setup(true);
    const app = makeApp();
    const { sessionId } = (await (await app.request("/v1/sessions", json(study))).json()) as { sessionId: string };
    await app.request(`/v1/sessions/${sessionId}/audio`, { method: "POST", headers: { "content-type": "audio/webm" }, body: new Uint8Array([1]) });
    await app.request(`/v1/sessions/${sessionId}/result`, json(upload(sessionId)));
    await queue.idle();
    expect((await store.getMeta(sessionId))?.purgedAt).toBeTypeOf("number");
    expect((await app.request(`/v1/sessions/${sessionId}/audio`)).status).toBe(404);
    expect((await store.readJson<Result>(sessionId, "result.json"))?.tasks[0].outcome).toBe("false-success");
    const late = await app.request(`/v1/sessions/${sessionId}/audio`, { method: "POST", headers: { "content-type": "audio/webm" }, body: new Uint8Array([9]) });
    expect(late.status).toBe(204);
    expect((await readdir(join(dataDir, "sessions", sessionId))).sort()).toEqual(["meta.json", "result.json"]);
  });

  it("creates a project whose study the widget can fetch", async () => {
    const app = makeApp();
    const res = await app.request(
      "/v1/projects",
      json({ feature: "Reports", mode: "clicks", ask: ["age", "role"], reward: "€10", color: "#5b5bd6", tasks: [{ prompt: "Find a report" }, { prompt: "Export it" }] }),
    );
    expect(res.status).toBe(201);
    const { projectId, studyId } = (await res.json()) as { projectId: string; studyId: string };
    const got = (await (await app.request(`/v1/projects/${projectId}/study`)).json()) as Record<string, unknown>;
    expect(got).toMatchObject({ studyId, feature: "Reports", mode: "clicks", ask: ["age", "role"], reward: "€10", tasks: [{ id: "t1", prompt: "Find a report" }, { id: "t2", prompt: "Export it" }] });
    expect((await app.request("/v1/projects", json({ feature: "X", tasks: [] }))).status).toBe(400);
    expect((await app.request("/v1/projects", json({ feature: "X", mode: "video", tasks: [{ prompt: "a" }] }))).status).toBe(400);
  });

  it("finalises an abandoned session from its last checkpoint (sendBeacon text/plain)", async () => {
    const app = makeApp();
    const { sessionId } = (await (await app.request("/v1/sessions", json(study))).json()) as { sessionId: string };
    const partial = upload(sessionId);
    const cp = await app.request(`/v1/sessions/${sessionId}/checkpoint`, {
      method: "POST",
      headers: { "content-type": "text/plain;charset=UTF-8" },
      body: JSON.stringify({ ...partial, tasks: partial.tasks.slice(0, 1), finished: false }),
    });
    expect(cp.status).toBe(204);

    expect(await sweepAbandoned(store, queue, 60_000)).toEqual([]); // too fresh
    expect(await sweepAbandoned(store, queue, 60_000, Date.now() + 61_000)).toEqual([sessionId]);
    await queue.idle();

    const result = (await store.readJson<Result>(sessionId, "result.json"))!;
    expect(result.abandoned).toBe(true);
    expect(result.finished).toBe(false);
    expect(result.tasks).toHaveLength(1);
    expect(result.summary).toContain("left before the end");
  });
});

describe("validation and voice", () => {
  it("rejects bad ids and bodies", async () => {
    const app = makeApp();
    expect((await app.request("/v1/sessions", json({}))).status).toBe(400);
    expect((await app.request("/v1/sessions", json({ projectId: "../etc" }))).status).toBe(400);
    expect((await app.request("/v1/sessions/..%2Fx/result", json({ projectId: "acme" }))).status).toBe(400);
    expect((await app.request("/v1/sessions/abc/result", json({ sessionId: "other", projectId: "acme" }))).status).toBe(400);
    expect((await app.request("/v1/sessions/nope")).status).toBe(404);
    expect((await app.request("/v1/sessions/nope/audio", { method: "POST", body: new Uint8Array([1]) })).status).toBe(404);
    const bad = await app.request("/v1/sessions", { method: "POST", headers: { "content-type": "application/json" }, body: "{" });
    expect(bad.status).toBe(400);
    expect(await bad.json()).toHaveProperty("error");
  });

  it("serves the seeded demo study config", async () => {
    const app = makeApp();
    const res = await app.request("/v1/projects/demo/study");
    expect(res.status).toBe(200);
    const study = (await res.json()) as { studyId: string; reward: string; tasks: { id: string; prompt: string }[] };
    expect(study.reward).toBe("€20 credit");
    expect(study.tasks.length).toBeGreaterThan(0);
    expect(study.tasks.every((t) => t.id && t.prompt)).toBe(true);
    expect((await app.request("/v1/projects/unknown/study")).status).toBe(404);
  });

  it("answers CORS preflight", async () => {
    const res = await makeApp().request("/v1/sessions", {
      method: "OPTIONS",
      headers: { origin: "http://localhost:5173", "access-control-request-method": "POST" },
    });
    expect(res.headers.get("access-control-allow-origin")).toBe("*");
  });

  it("opts into Private Network Access for the public site", async () => {
    const res = await makeApp().request("/v1/projects/demo/study", {
      method: "OPTIONS",
      headers: {
        origin: "https://peareasy.github.io",
        "access-control-request-method": "GET",
        "access-control-request-private-network": "true",
      },
    });
    expect(res.status).toBeLessThan(300);
    expect(res.headers.get("access-control-allow-origin")).toBe("*");
    expect(res.headers.get("access-control-allow-private-network")).toBe("true");
  });

  it("returns 501 for /v1/voice/token without a key", async () => {
    const res = await makeApp().request("/v1/voice/token", json({}));
    expect(res.status).toBe(501);
    expect(((await res.json()) as { error: string }).error).toMatch(/OPENAI_API_KEY/);
  });

  it("passes a minted token through, and falls back to mock when minting fails", async () => {
    const ok: VoiceMinter = {
      provider: "openai-realtime",
      mint: async () => ({ provider: "openai-realtime", clientSecret: "ek_test", callsUrl: "https://x", model: "m", expiresAt: 1 }),
    };
    const res = await makeApp(ok).request("/v1/voice/token", json({}));
    expect(await res.json()).toMatchObject({ clientSecret: "ek_test" });

    const failing: VoiceMinter = { provider: "openai-realtime", mint: async () => Promise.reject(new Error("boom")) };
    const start = await makeApp(failing).request("/v1/sessions", json(study));
    expect(start.status).toBe(201);
    expect(await start.json()).toMatchObject({ voice: { provider: "mock" }, voiceError: "boom" });
    expect((await makeApp(failing).request("/v1/voice/token", json({}))).status).toBe(502);
  });
});

describe("KV store (Cloudflare Worker)", () => {
  it("runs the same round trip on KV keys that mirror the folder layout", async () => {
    const kv = new MemoryKV();
    store = new KvStore(kv, 4); // tiny audio limit to exercise the drop
    await store.init();
    setup(false);
    const app = makeApp();

    const { sessionId } = (await (await app.request("/v1/sessions", json({ ...study, mode: "clicks", profile: { role: "PM" } }))).json()) as {
      sessionId: string;
    };
    const audio = (n: number, append = false) =>
      app.request(`/v1/sessions/${sessionId}/audio${append ? "?append=1" : ""}`, {
        method: "POST",
        headers: { "content-type": "audio/webm" },
        body: new Uint8Array(n).fill(7),
      });
    await audio(3);
    expect((await store.getMeta(sessionId))?.hasAudio).toBe(true);
    await audio(3, true); // 6 bytes > limit 4: dropped, noted
    expect((await store.getMeta(sessionId))?.audioNote).toMatch(/20 MB/);

    await app.request(`/v1/sessions/${sessionId}/result`, json(upload(sessionId)));
    await queue.idle();

    const keys = [...kv.data.keys()];
    for (const k of ["meta.json", "result.json", "transcript.json", "interactions.json", "audio.webm"]) {
      expect(keys).toContain(`sessions/${sessionId}/${k}`);
    }
    expect(keys).toContain(`outbox/${sessionId}.json`);
    expect(keys).toContain("projects/demo/study.json");
    expect(JSON.parse(kv.data.get("projects/acme/sessions.json") as string)).toEqual([sessionId]); // per-project index

    const list = (await (await app.request("/v1/projects/acme/sessions")).json()) as { sessions: Record<string, unknown>[] };
    expect(list.sessions).toHaveLength(1);
    expect(list.sessions[0]).toMatchObject({
      sessionId,
      mode: "clicks",
      profile: { role: "PM" },
      status: "processed",
      tasks: [
        { taskId: "export", outcome: "false-success", ease: 3 },
        { taskId: "share", outcome: "stuck", ease: 2 },
        { taskId: "filter", outcome: "completed", ease: 6 },
      ],
    });
    expect(list.sessions[0].summary).toContain("1 of 3 tasks completed");

    const a = await app.request(`/v1/sessions/${sessionId}/audio`);
    expect([...new Uint8Array(await a.arrayBuffer())]).toEqual([7, 7, 7]);

    setup(true);
    await makeApp().request(`/v1/sessions/${sessionId}/result`, json(upload(sessionId)));
    await queue.idle();
    expect([...kv.data.keys()].filter((k) => k.startsWith(`sessions/${sessionId}/`)).sort()).toEqual([
      `sessions/${sessionId}/meta.json`,
      `sessions/${sessionId}/result.json`,
    ]);
  });
});

describe("company delivery", () => {
  it("serves the raw files for a session", async () => {
    const app = makeApp();
    const { sessionId } = (await (await app.request("/v1/sessions", json(study))).json()) as { sessionId: string };
    expect((await app.request(`/v1/sessions/${sessionId}/raw`)).status).toBe(404); // nothing uploaded yet
    await app.request(`/v1/sessions/${sessionId}/result`, json(upload(sessionId)));
    await queue.idle();
    const raw = (await (await app.request(`/v1/sessions/${sessionId}/raw`)).json()) as Record<string, unknown[]> & { meta: { sessionId: string } };
    expect(raw.meta.sessionId).toBe(sessionId);
    expect(raw.transcript).toHaveLength(5);
    expect(raw.interactions).toHaveLength(6);
    expect(raw.signals).toHaveLength(1);
    expect(raw.tasks).toHaveLength(3);
    expect((await app.request("/v1/sessions/nope/raw")).status).toBe(404);
  });

  it("POSTs a Slack-style message to the project's notifyUrl and records the outcome in the outbox", async () => {
    const calls: { url: string; body: Record<string, unknown> }[] = [];
    const fakeFetch = (async (url: string, init: RequestInit) => {
      calls.push({ url, body: JSON.parse(String(init.body)) });
      return new Response("ok", { status: 200 });
    }) as unknown as typeof fetch;
    const log = (m: string) => logs.push(m);
    const processor = new Processor(
      store,
      new MockSummarizer(),
      new MultiNotifier([new ProjectNotifier(store, "https://bolo.example", fakeFetch), new OutboxNotifier(store, log)]),
      log,
    );
    queue = new InProcessQueue((id) => processor.process(id).then(() => undefined));
    const app = makeApp();

    expect((await app.request("/v1/projects", json({ feature: "Reports", tasks: [{ prompt: "a" }], notifyUrl: "http://insecure" }))).status).toBe(400);
    const { projectId } = (await (
      await app.request("/v1/projects", json({ feature: "Reports", tasks: [{ prompt: "Export it" }], notifyUrl: "https://hooks.slack.test/T/B/secret" }))
    ).json()) as { projectId: string };
    const pub = (await (await app.request(`/v1/projects/${projectId}/study`)).json()) as Record<string, unknown>;
    expect(pub.notifyUrl).toBeUndefined(); // secret never served back
    expect(pub.notify).toBe(true);

    const { sessionId } = (await (await app.request("/v1/sessions", json({ projectId, tasks: [{ id: "t1", prompt: "Export it" }] }))).json()) as {
      sessionId: string;
    };
    const u = upload(sessionId);
    await app.request(
      `/v1/sessions/${sessionId}/result`,
      json({ ...u, projectId, studyId: undefined, tasks: [{ taskId: "t1", outcome: "completed", ease: 6, startedAt: 0, endedAt: 9000, nudges: 0 }] }),
    );
    await queue.idle();

    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe("https://hooks.slack.test/T/B/secret");
    expect(calls[0].body.text).toBe(
      `Bolo: new session on Reports: 1 of 1 task completed, ease 6/7. https://bolo.example/results.html?project=${projectId}`,
    );
    expect(calls[0].body).toMatchObject({ sessionId, projectId });
    const outbox = JSON.parse(await readFile(join(dataDir, "outbox", `${sessionId}.json`), "utf8"));
    expect(outbox.delivery).toMatchObject({ host: "hooks.slack.test", ok: true, status: 200 });
    expect(JSON.stringify(outbox)).not.toContain("secret");
  });
});
