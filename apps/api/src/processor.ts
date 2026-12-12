// Processing: session folder in, result.json + notification out.
// The queue is pluggable; the default runs jobs one at a time in-process.

import { analyze } from "./analyze.js";
import type { Notifier } from "./notifier.js";
import type { SessionStore } from "./store.js";
import type { Summarizer } from "./summarizer.js";
import { MockSummarizer } from "./summarizer.js";
import type { Interaction, Meta, Notification, Result, SessionUpload, Signal, Study, TaskResultIn, TranscriptEntry } from "./types.js";

export interface ProcessingQueue {
  enqueue(sessionId: string): void;
  /** Resolves when nothing is queued or running (tests, shutdown). */
  idle(): Promise<void>;
}

export class InProcessQueue implements ProcessingQueue {
  private tail: Promise<void> = Promise.resolve();
  private pending = new Set<string>();

  constructor(private run: (sessionId: string) => Promise<void>) {}

  enqueue(sessionId: string): void {
    if (this.pending.has(sessionId)) return; // already waiting; it will read the latest files
    this.pending.add(sessionId);
    this.tail = this.tail.then(async () => {
      this.pending.delete(sessionId);
      await this.run(sessionId).catch((e) => console.error(`[process] ${sessionId} crashed:`, e));
    });
  }

  idle(): Promise<void> {
    return this.tail;
  }
}

export class Processor {
  private fallback = new MockSummarizer();

  constructor(
    private store: SessionStore,
    private summarizer: Summarizer,
    private notifier: Notifier,
    private log: (msg: string) => void = console.log,
    /** Z2D_DELETE_RAW_AFTER_PROCESSING: delete raw files once result.json exists. Off by default. */
    private opts: { deleteRaw?: boolean } = {},
  ) {}

  /** Reads the session folder back (not the request) so any queue/worker can run it. */
  async loadUpload(id: string, meta: Meta): Promise<SessionUpload> {
    const [transcript, interactions, signals, tasks] = await Promise.all([
      this.store.readJson<TranscriptEntry[]>(id, "transcript.json"),
      this.store.readJson<Interaction[]>(id, "interactions.json"),
      this.store.readJson<Signal[]>(id, "signals.json"),
      this.store.readJson<(TaskResultIn & { prompt?: string })[]>(id, "tasks.json"),
    ]);
    return {
      sessionId: id,
      projectId: meta.projectId,
      studyId: meta.studyId,
      provider: meta.provider ?? "unknown",
      startedAt: meta.startedAt ?? meta.createdAt,
      durationMs: meta.durationMs ?? 0,
      finished: meta.finished ?? false,
      pageUrl: meta.pageUrl ?? "",
      transcript: transcript ?? [],
      interactions: interactions ?? [],
      signals: signals ?? [],
      tasks: (tasks ?? []).map(({ prompt: _prompt, ...t }) => t),
    };
  }

  async process(id: string): Promise<Result | null> {
    const meta = await this.store.getMeta(id);
    if (!meta) {
      this.log(`[process] ${id}: no meta.json, skipped`);
      return null;
    }
    try {
      const upload = await this.loadUpload(id, meta);
      const study = await this.store.readJson<Study>(id, "study.json");
      const analysis = analyze(upload, study);

      let summarizerName = this.summarizer.name;
      let summary;
      try {
        summary = await this.summarizer.summarize({ upload, study, analysis });
      } catch (e) {
        this.log(`[process] ${id}: summarizer "${this.summarizer.name}" failed (${(e as Error).message}); using mock`);
        summary = await this.fallback.summarize({ upload, study, analysis });
        summarizerName = `${this.fallback.name} (fallback)`;
      }

      const result: Result = {
        sessionId: id,
        projectId: meta.projectId,
        studyId: meta.studyId,
        processedAt: Date.now(),
        summarizer: summarizerName,
        finished: upload.finished,
        abandoned: meta.abandoned ?? false,
        durationMs: upload.durationMs,
        ...analysis,
        ...summary,
      };
      await this.store.writeJson(id, "result.json", result);
      // Privacy switch: raw recordings and logs go as soon as the result exists.
      if (this.opts.deleteRaw) await this.store.purgeRaw(id);
      await this.store.updateMeta(id, {
        projectId: meta.projectId,
        status: "processed",
        processedAt: result.processedAt,
        purgedAt: this.opts.deleteRaw ? Date.now() : undefined,
        error: null,
      });

      const n: Notification = {
        event: "session.processed",
        sentAt: Date.now(),
        sessionId: id,
        projectId: meta.projectId,
        studyId: meta.studyId,
        result,
      };
      try {
        await this.notifier.notify(n);
      } catch (e) {
        // Result is stored; a failed delivery is recorded, not fatal.
        this.log(`[notify] ${id}: ${(e as Error).message}`);
        await this.store.updateMeta(id, { projectId: meta.projectId, error: `notify: ${(e as Error).message}` });
      }
      this.log(`[process] ${id}: ${result.summary}`);
      return result;
    } catch (e) {
      this.log(`[process] ${id} failed: ${(e as Error).message}`);
      await this.store.updateMeta(id, { projectId: meta.projectId, status: "failed", error: (e as Error).message });
      return null;
    }
  }
}
