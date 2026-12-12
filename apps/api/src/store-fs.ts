// Folder-backed store for the local Node server: key "a/b.json" is the file
// <dataDir>/a/b.json. JSON is written atomically (tmp + rename).

import { appendFile, mkdir, readFile, readdir, rename, rm, stat, writeFile } from "node:fs/promises";
import { createReadStream } from "node:fs";
import { Readable } from "node:stream";
import { dirname, join } from "node:path";
import { randomHex, SessionStore, type Blob } from "./store.js";

export class FsStore extends SessionStore {
  constructor(readonly dataDir: string) {
    super();
  }

  override async init(): Promise<void> {
    await mkdir(join(this.dataDir, "sessions"), { recursive: true });
    await mkdir(join(this.dataDir, "outbox"), { recursive: true });
    await super.init();
  }

  describe(key: string): string {
    return join(this.dataDir, key);
  }

  protected async readText(key: string): Promise<string | null> {
    try {
      return await readFile(join(this.dataDir, key), "utf8");
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === "ENOENT") return null;
      throw e;
    }
  }

  protected async writeText(key: string, text: string): Promise<void> {
    await writeAtomic(join(this.dataDir, key), text);
  }

  protected async writeBytes(key: string, bytes: Uint8Array, append: boolean): Promise<boolean> {
    const path = join(this.dataDir, key);
    if (append) {
      await mkdir(dirname(path), { recursive: true });
      await appendFile(path, bytes);
    } else {
      await writeAtomic(path, bytes);
    }
    return true;
  }

  protected async openBytes(key: string): Promise<Blob | null> {
    const path = join(this.dataDir, key);
    const s = await stat(path).catch(() => null);
    if (!s?.isFile()) return null;
    return { body: Readable.toWeb(createReadStream(path)) as ReadableStream<Uint8Array>, size: s.size };
  }

  protected async remove(key: string): Promise<void> {
    await rm(join(this.dataDir, key), { force: true, recursive: true });
  }

  protected async listSessionIds(): Promise<string[]> {
    return readdir(join(this.dataDir, "sessions")).catch(() => []);
  }

  protected async listSessionFiles(id: string): Promise<string[]> {
    return readdir(join(this.dataDir, "sessions", id)).catch(() => []);
  }
}

async function writeAtomic(path: string, data: string | Uint8Array): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  const tmp = `${path}.${process.pid}.${randomHex(3)}.tmp`;
  await writeFile(tmp, data);
  await rename(tmp, path);
}
