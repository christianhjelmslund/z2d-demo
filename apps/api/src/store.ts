// The "database". Keys mirror a folder layout:
//   sessions/<id>/meta.json, sessions/<id>/result.json, sessions/<id>/audio.webm, ...
//   projects/<projectId>/study.json
//   outbox/<sessionId>.json
// SessionStore holds the logic; subclasses supply byte storage:
//   FsStore (store-fs.ts): a folder on disk, for the local Node server.
//   KvStore (store-kv.ts): Cloudflare Workers KV, for the hosted Worker.
// No Node imports here: this file also runs on Workers.

import type { Meta, StudyTask } from "./types.js";

export interface ProjectStudy {
  studyId: string;
  reward?: string;
  feature?: string;
  mode?: "voice" | "clicks";
  ask?: string[];
  color?: string;
  /** https URL the result is POSTed to (e.g. a Slack incoming webhook). Never served back. */
  notifyUrl?: string;
  createdAt?: number;
  tasks: StudyTask[];
}

/** Everything in a session folder except these two is raw and deleted after processing (when enabled). */
export const KEEP_FILES = ["meta.json", "result.json"] as const;

/** Seeded on start for project "demo" if missing. */
export const DEMO_STUDY: ProjectStudy = {
  studyId: "demo-reports",
  reward: "€20 credit",
  feature: "Reports",
  tasks: [
    { id: "find-report", prompt: "Find last month's sales report." },
    { id: "export-csv", prompt: "Export that report as a CSV file.", success: { clicked: "Export" } },
    { id: "share", prompt: "Share the report with a teammate." },
  ],
};

export const ID_RE = /^[A-Za-z0-9_-]{1,80}$/;

export const AUDIO_FILES = ["audio.webm", "audio.mp4"] as const;

export interface Blob {
  body: ReadableStream<Uint8Array> | Uint8Array;
  size: number;
}

/**
 * Global fetch, called unbound. Workers throw "Illegal invocation" when fetch
 * is stored as a property and called as this.fetchImpl(...).
 */
export const boundFetch: typeof fetch = (input, init) => fetch(input, init);

export function randomHex(bytes: number): string {
  const a = new Uint8Array(bytes);
  crypto.getRandomValues(a);
  return [...a].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export abstract class SessionStore {
  // --- storage primitives (keys are relative paths) ---
  protected abstract readText(key: string): Promise<string | null>;
  protected abstract writeText(key: string, text: string): Promise<void>;
  /** false: not stored (too big for this backend). */
  protected abstract writeBytes(key: string, bytes: Uint8Array, append: boolean): Promise<boolean>;
  protected abstract openBytes(key: string): Promise<Blob | null>;
  protected abstract remove(key: string): Promise<void>;
  /** ids under sessions/ */
  protected abstract listSessionIds(): Promise<string[]>;
  /** file names under sessions/<id>/ */
  protected abstract listSessionFiles(id: string): Promise<string[]>;
  /** Human-readable location of a key, for logs. */
  abstract describe(key: string): string;

  static newId(): string {
    return `s_${Date.now().toString(36)}_${randomHex(4)}`;
  }

  async init(): Promise<void> {
    if (!(await this.readText("projects/demo/study.json"))) await this.writeProjectStudy("demo", DEMO_STUDY);
  }

  protected key(id: string, name: string): string {
    return `sessions/${checkId(id)}/${name}`;
  }

  async writeJson(id: string, name: string, value: unknown): Promise<void> {
    await this.writeText(this.key(id, name), JSON.stringify(value, null, 2) + "\n");
  }

  async readJson<T>(id: string, name: string): Promise<T | null> {
    const t = await this.readText(this.key(id, name));
    return t === null ? null : (JSON.parse(t) as T);
  }

  getMeta(id: string): Promise<Meta | null> {
    return this.readJson<Meta>(id, "meta.json");
  }

  /** Read-modify-write meta.json, serialised per id within this process/isolate. */
  async updateMeta(id: string, patch: Partial<Meta> & Pick<Meta, "projectId">): Promise<Meta> {
    return this.lock(id, async () => {
      const now = Date.now();
      const prev = await this.getMeta(id);
      if (!prev) await this.indexSession(patch.projectId, id);
      const next: Meta = {
        status: "started",
        createdAt: now,
        ...prev,
        ...stripUndefined(patch),
        sessionId: id,
        updatedAt: now,
      } as Meta;
      await this.writeJson(id, "meta.json", next);
      return next;
    });
  }

  /** Returns the stored file name, or null if the backend could not keep it (size). */
  async writeAudio(id: string, bytes: Uint8Array, contentType: string, append: boolean): Promise<string | null> {
    const name = contentType.includes("mp4") ? "audio.mp4" : "audio.webm";
    return (await this.writeBytes(this.key(id, name), bytes, append)) ? name : null;
  }

  async openAudio(id: string): Promise<(Blob & { type: string }) | null> {
    for (const name of AUDIO_FILES) {
      const b = await this.openBytes(this.key(id, name));
      if (b) return { ...b, type: name.endsWith("mp4") ? "audio/mp4" : "audio/webm" };
    }
    return null;
  }

  private indexKey(projectId: string): string {
    return `projects/${checkId(projectId)}/sessions.json`;
  }

  /**
   * Per-project list of session ids, so listing a project reads one key
   * instead of scanning every session (KV list is slow, eventually
   * consistent, and a full scan runs into Worker per-request limits).
   */
  private async indexSession(projectId: string, id: string): Promise<void> {
    await this.lock(`index:${projectId}`, async () => {
      const t = await this.readText(this.indexKey(projectId));
      const ids: string[] = t ? JSON.parse(t) : [];
      if (!ids.includes(id)) {
        ids.push(id);
        await this.writeText(this.indexKey(projectId), JSON.stringify(ids));
      }
    });
  }

  /** Newest first, at most `limit`. Falls back to a full scan for projects from before the index. */
  async listProjectMetas(projectId: string, limit = 100): Promise<Meta[]> {
    const t = await this.readText(this.indexKey(projectId));
    if (!t) return (await this.listMetas()).filter((m) => m.projectId === projectId).slice(0, limit);
    const ids = (JSON.parse(t) as string[]).slice(-limit);
    const metas = await Promise.all(ids.map((id) => this.getMeta(id)));
    return metas.filter((m): m is Meta => !!m).sort((a, b) => b.createdAt - a.createdAt);
  }

  async listMetas(): Promise<Meta[]> {
    const ids = (await this.listSessionIds()).filter((id) => ID_RE.test(id));
    const metas = await Promise.all(ids.map((id) => this.getMeta(id).catch(() => null)));
    return metas.filter((m): m is Meta => !!m).sort((a, b) => b.createdAt - a.createdAt);
  }

  /** Deletes raw session files (audio, transcript, interactions, ...). Keeps meta.json and result.json. */
  async purgeRaw(id: string): Promise<string[]> {
    const raw = (await this.listSessionFiles(checkId(id))).filter((n) => !(KEEP_FILES as readonly string[]).includes(n));
    await Promise.all(raw.map((n) => this.remove(this.key(id, n))));
    return raw;
  }

  async writeOutbox(id: string, value: unknown): Promise<string> {
    const key = `outbox/${checkId(id)}.json`;
    await this.writeText(key, JSON.stringify(value, null, 2) + "\n");
    return this.describe(key);
  }

  async writeProjectStudy(projectId: string, study: ProjectStudy): Promise<void> {
    await this.writeText(`projects/${checkId(projectId)}/study.json`, JSON.stringify(study, null, 2) + "\n");
  }

  async getProjectStudy(projectId: string): Promise<ProjectStudy | null> {
    const t = await this.readText(`projects/${checkId(projectId)}/study.json`);
    return t === null ? null : (JSON.parse(t) as ProjectStudy);
  }

  private locks = new Map<string, Promise<unknown>>();
  private lock<T>(id: string, fn: () => Promise<T>): Promise<T> {
    const prev = this.locks.get(id) ?? Promise.resolve();
    const run = prev.then(fn, fn);
    const settled = run.catch(() => undefined);
    this.locks.set(id, settled);
    settled.then(() => {
      if (this.locks.get(id) === settled) this.locks.delete(id);
    });
    return run;
  }
}

export function checkId(id: string): string {
  if (!ID_RE.test(id)) throw new Error(`invalid id: ${id}`);
  return id;
}

function stripUndefined<T extends object>(o: T): Partial<T> {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as Partial<T>;
}
