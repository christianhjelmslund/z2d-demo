// Sends the processed result to the company. The outbox notifier is the mock:
// it writes data/outbox/<sessionId>.json and logs. WebhookNotifier POSTs the
// same payload when Z2D_WEBHOOK_URL is set.

import type { Notification } from "./types.js";
import type { SessionStore } from "./store.js";

export interface Notifier {
  readonly name: string;
  notify(n: Notification): Promise<void>;
}

export class OutboxNotifier implements Notifier {
  readonly name = "outbox";
  constructor(
    private store: SessionStore,
    private log: (msg: string) => void = console.log,
  ) {}

  async notify(n: Notification): Promise<void> {
    const path = await this.store.writeOutbox(n.sessionId, n);
    this.log(`[notify] ${n.event} ${n.projectId}/${n.sessionId} -> ${path}`);
  }
}

export class WebhookNotifier implements Notifier {
  readonly name = "webhook";
  constructor(
    private url: string,
    private fetchImpl: typeof fetch = fetch,
  ) {}

  async notify(n: Notification): Promise<void> {
    const res = await this.fetchImpl(this.url, {
      method: "POST",
      headers: { "content-type": "application/json", "user-agent": "z2d-webhook/0" },
      body: JSON.stringify(n),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) throw new Error(`webhook ${this.url} answered HTTP ${res.status}`);
  }
}

/** Runs every notifier; one failing does not stop the others. */
export class MultiNotifier implements Notifier {
  readonly name: string;
  constructor(readonly notifiers: Notifier[]) {
    this.name = notifiers.map((n) => n.name).join("+");
  }

  async notify(n: Notification): Promise<void> {
    const results = await Promise.allSettled(this.notifiers.map((x) => x.notify(n)));
    const failed = results.filter((r): r is PromiseRejectedResult => r.status === "rejected");
    if (failed.length) throw new Error(failed.map((f) => String(f.reason?.message ?? f.reason)).join("; "));
  }
}
