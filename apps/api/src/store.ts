// The "database": one folder per session under <dataDir>/sessions/<id>/.
// Plain JSON files, written atomically (tmp + rename) so a reader never sees
// half a file. Good enough for a mock; swap for a real store behind the same
// methods later.

import { mkdir, readFile, readdir, rename, rm, writeFile, appendFile, stat } from "node:fs/promises";
import { createReadStream } from "node:fs";
import { dirname, join } from "node:path";
import { randomBytes } from "node:crypto";
import type { Meta, StudyTask } from "./types.js";

export interface ProjectStudy {
  studyId: string;
  reward?: string;
  feature?: string;
  mode?: "voice" | "clicks";
  ask?: string[];
  color?: string;
  createdAt?: number;
  tasks: StudyTask[];
}

/** Everything in a session folder except these two is raw and deleted after processing. */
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

export class SessionStore {
  readonly sessionsDir: string;
  readonly outboxDir: string;

  constructor(readonly dataDir: string) {
    this.sessionsDir = join(dataDir, "sessions");
    this.outboxDir = join(dataDir, "outbox");
  }

  async init(): Promise<void> {
    await mkdir(this.sessionsDir, { recursive: true });
    await mkdir(this.outboxDir, { recursive: true });
    const demo = join(this.dataDir, "projects", "demo", "study.json");
    if (!(await stat(demo).catch(() => null))) {
      await mkdir(dirname(demo), { recursive: true });
      await writeAtomic(demo, JSON.stringify(DEMO_STUDY, null, 2) + "\n");
    }
  }

  async writeProjectStudy(projectId: string, study: ProjectStudy): Promise<void> {
    const dir = join(this.dataDir, "projects", this.checkId(projectId));
    await mkdir(dir, { recursive: true });
    await writeAtomic(join(dir, "study.json"), JSON.stringify(study, null, 2) + "\n");
  }

  /** Deletes raw session files (audio, transcript, interactions, ...). Keeps meta.json and result.json. */
  async purgeRaw(id: string): Promise<string[]> {
    const dir = this.dir(id);
    const names = await readdir(dir).catch(() => [] as string[]);
    const raw = names.filter((n) => !(KEEP_FILES as readonly string[]).includes(n));
    await Promise.all(raw.map((n) => rm(join(dir, n), { force: true, recursive: true })));
    return raw;
  }

  /** data/projects/<projectId>/study.json, or null. */
  async getProjectStudy(projectId: string): Promise<ProjectStudy | null> {
    try {
      return JSON.parse(await readFile(join(this.dataDir, "projects", this.checkId(projectId), "study.json"), "utf8"));
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === "ENOENT") return null;
      throw e;
    }
  }

  static newId(): string {
    return `s_${Date.now().toString(36)}_${randomBytes(4).toString("hex")}`;
  }

  dir(id: string): string {
    if (!ID_RE.test(id)) throw new Error(`invalid session id: ${id}`);
    return join(this.sessionsDir, id);
  }

  async exists(id: string): Promise<boolean> {
    return stat(this.dir(id)).then(
      () => true,
      () => false,
    );
  }

  async writeJson(id: string, name: string, value: unknown): Promise<void> {
    const dir = this.dir(id);
    await mkdir(dir, { recursive: true });
    await writeAtomic(join(dir, name), JSON.stringify(value, null, 2) + "\n");
  }

  async readJson<T>(id: string, name: string): Promise<T | null> {
    try {
      return JSON.parse(await readFile(join(this.dir(id), name), "utf8")) as T;
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === "ENOENT") return null;
      throw e;
    }
  }

  getMeta(id: string): Promise<Meta | null> {
    return this.readJson<Meta>(id, "meta.json");
  }

  /** Read-modify-write meta.json. Callers in this process are serialised per id. */
  async updateMeta(id: string, patch: Partial<Meta> & Pick<Meta, "projectId">): Promise<Meta> {
    return this.lock(id, async () => {
      const now = Date.now();
      const prev = await this.getMeta(id);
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

  async writeAudio(id: string, bytes: Uint8Array, contentType: string, append: boolean): Promise<string> {
    const name = contentType.includes("mp4") ? "audio.mp4" : "audio.webm";
    const dir = this.dir(id);
    await mkdir(dir, { recursive: true });
    const path = join(dir, name);
    if (append) await appendFile(path, bytes);
    else await writeAtomic(path, bytes);
    return name;
  }

  async findAudio(id: string): Promise<{ path: string; type: string; size: number } | null> {
    for (const name of AUDIO_FILES) {
      const path = join(this.dir(id), name);
      const s = await stat(path).catch(() => null);
      if (s?.isFile()) return { path, type: name.endsWith("mp4") ? "audio/mp4" : "audio/webm", size: s.size };
    }
    return null;
  }

  audioStream(path: string) {
    return createReadStream(path);
  }

  async listMetas(): Promise<Meta[]> {
    const ids = await readdir(this.sessionsDir).catch(() => [] as string[]);
    const metas = await Promise.all(ids.filter((id) => ID_RE.test(id)).map((id) => this.getMeta(id).catch(() => null)));
    return metas.filter((m): m is Meta => !!m).sort((a, b) => b.createdAt - a.createdAt);
  }

  async writeOutbox(id: string, value: unknown): Promise<string> {
    await mkdir(this.outboxDir, { recursive: true });
    const path = join(this.outboxDir, `${this.checkId(id)}.json`);
    await writeAtomic(path, JSON.stringify(value, null, 2) + "\n");
    return path;
  }

  private checkId(id: string): string {
    if (!ID_RE.test(id)) throw new Error(`invalid session id: ${id}`);
    return id;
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

async function writeAtomic(path: string, data: string | Uint8Array): Promise<void> {
  const tmp = `${path}.${process.pid}.${randomBytes(3).toString("hex")}.tmp`;
  await writeFile(tmp, data);
  await rename(tmp, path);
}

function stripUndefined<T extends object>(o: T): Partial<T> {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as Partial<T>;
}
