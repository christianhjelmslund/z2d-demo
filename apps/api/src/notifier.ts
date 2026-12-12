// Sends the processed result to the company. The outbox notifier is the mock:
// it writes data/outbox/<sessionId>.json and logs. WebhookNotifier POSTs the
// same payload when Z2D_WEBHOOK_URL is set.

import type { Notification, Result } from "./types.js";
import type { SessionStore } from "./store.js";
import { boundFetch } from "./store.js";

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
    private fetchImpl: typeof fetch = boundFetch,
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

/** One line for humans (Slack shows `text`). */
export function summaryLine(feature: string | undefined, r: Result, resultsUrl: string): string {
  const done = r.tasks.filter((t) => t.outcome === "completed").length;
  const ease = r.ease.mean === null ? "" : `, ease ${r.ease.mean}/7`;
  const tasks = r.tasks.length ? `${done} of ${r.tasks.length} task${r.tasks.length === 1 ? "" : "s"} completed${ease}` : "no tasks attempted";
  return `Bolo: new session on ${feature || r.projectId}: ${tasks}. ${resultsUrl}`;
}

/**
 * POSTs { text, sessionId, projectId, result } to the project's notifyUrl
 * (study.json). Never throws: the outcome lands in n.delivery, which the
 * outbox entry written after it records.
 */
export class ProjectNotifier implements Notifier {
  readonly name = "project-webhook";
  constructor(
    private store: SessionStore,
    /** origin serving results.html, e.g. https://z2d.x.workers.dev */
    private publicOrigin: string,
    private fetchImpl: typeof fetch = boundFetch,
    private timeoutMs = 5000,
  ) {}

  async notify(n: Notification): Promise<void> {
    const study = await this.store.getProjectStudy(n.projectId).catch(() => null);
    if (!study?.notifyUrl) return;
    const url = study.notifyUrl;
    const host = safeHost(url);
    const resultsUrl = `${this.publicOrigin.replace(/\/$/, "")}/results.html?project=${encodeURIComponent(n.projectId)}`;
    const body = { text: summaryLine(study.feature, n.result, resultsUrl), sessionId: n.sessionId, projectId: n.projectId, result: n.result };
    try {
      const res = await this.fetchImpl(url, {
        method: "POST",
        headers: { "content-type": "application/json", "user-agent": "bolo-notify/0" },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(this.timeoutMs),
      });
      n.delivery = { host, ok: res.ok, status: res.status, at: Date.now() };
    } catch (e) {
      n.delivery = { host, ok: false, error: (e as Error).message, at: Date.now() };
    }
  }
}

function safeHost(u: string): string {
  try {
    return new URL(u).host;
  } catch {
    return "invalid";
  }
}

/** Runs notifiers in order (so the outbox, listed last, records earlier deliveries); one failing does not stop the others. */
export class MultiNotifier implements Notifier {
  readonly name: string;
  constructor(readonly notifiers: Notifier[]) {
    this.name = notifiers.map((n) => n.name).join("+");
  }

  async notify(n: Notification): Promise<void> {
    const errors: string[] = [];
    for (const x of this.notifiers) {
      try {
        await x.notify(n);
      } catch (e) {
        errors.push((e as Error).message);
      }
    }
    if (errors.length) throw new Error(errors.join("; "));
  }
}
