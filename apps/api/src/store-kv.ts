// Cloudflare Workers KV store for the hosted Worker. Keys are the same
// relative paths the folder store uses. KV is eventually consistent across
// locations (fine for a demo) and values max out at 25 MiB, so audio over
// MAX_AUDIO_BYTES is dropped and noted in meta.

import { SessionStore, type Blob } from "./store.js";

/** The subset of the Workers KV binding we use (so we need no workers-types). */
export interface KVLike {
  get(key: string, type: "text"): Promise<string | null>;
  get(key: string, type: "arrayBuffer"): Promise<ArrayBuffer | null>;
  put(key: string, value: string | ArrayBuffer | Uint8Array): Promise<void>;
  delete(key: string): Promise<void>;
  list(opts: { prefix?: string; cursor?: string }): Promise<{ keys: { name: string }[]; list_complete: boolean; cursor?: string }>;
}

export const MAX_AUDIO_BYTES = 20 * 1024 * 1024;

export class KvStore extends SessionStore {
  constructor(
    private kv: KVLike,
    private maxBytes = MAX_AUDIO_BYTES,
  ) {
    super();
  }

  describe(key: string): string {
    return `kv:${key}`;
  }

  protected readText(key: string): Promise<string | null> {
    return this.kv.get(key, "text");
  }

  protected writeText(key: string, text: string): Promise<void> {
    return this.kv.put(key, text);
  }

  protected async writeBytes(key: string, bytes: Uint8Array, append: boolean): Promise<boolean> {
    let data = bytes;
    if (append) {
      const prev = await this.kv.get(key, "arrayBuffer");
      if (prev) {
        data = new Uint8Array(prev.byteLength + bytes.byteLength);
        data.set(new Uint8Array(prev), 0);
        data.set(bytes, prev.byteLength);
      }
    }
    if (data.byteLength > this.maxBytes) return false;
    await this.kv.put(key, data);
    return true;
  }

  protected async openBytes(key: string): Promise<Blob | null> {
    const buf = await this.kv.get(key, "arrayBuffer");
    return buf ? { body: new Uint8Array(buf), size: buf.byteLength } : null;
  }

  protected remove(key: string): Promise<void> {
    return this.kv.delete(key);
  }

  private async listKeys(prefix: string): Promise<string[]> {
    const out: string[] = [];
    let cursor: string | undefined;
    do {
      const page = await this.kv.list({ prefix, cursor });
      out.push(...page.keys.map((k) => k.name));
      cursor = page.list_complete ? undefined : page.cursor;
    } while (cursor);
    return out;
  }

  protected async listSessionIds(): Promise<string[]> {
    return (await this.listKeys("sessions/"))
      .filter((k) => k.endsWith("/meta.json"))
      .map((k) => k.slice("sessions/".length, -"/meta.json".length));
  }

  protected async listSessionFiles(id: string): Promise<string[]> {
    const prefix = `sessions/${id}/`;
    return (await this.listKeys(prefix)).map((k) => k.slice(prefix.length));
  }
}

/** In-memory KVLike for tests and local experiments. */
export class MemoryKV implements KVLike {
  readonly data = new Map<string, string | Uint8Array>();

  async get(key: string, type: "text" | "arrayBuffer"): Promise<any> {
    const v = this.data.get(key);
    if (v === undefined) return null;
    if (type === "text") return typeof v === "string" ? v : new TextDecoder().decode(v);
    const bytes = typeof v === "string" ? new TextEncoder().encode(v) : v;
    return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  }

  async put(key: string, value: string | ArrayBuffer | Uint8Array): Promise<void> {
    this.data.set(key, typeof value === "string" ? value : new Uint8Array(value instanceof Uint8Array ? value.slice() : value));
  }

  async delete(key: string): Promise<void> {
    this.data.delete(key);
  }

  async list({ prefix = "" }: { prefix?: string }) {
    const keys = [...this.data.keys()].filter((k) => k.startsWith(prefix)).sort().map((name) => ({ name }));
    return { keys, list_complete: true };
  }
}
