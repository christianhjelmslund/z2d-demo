// Deterministic part of processing: per-task outcomes (with success checks),
// ease, behaviour signals from the interaction log. No AI here; the
// Summarizer adds the summary and picks quotes.

import type {
  FinalOutcome,
  Interaction,
  SessionUpload,
  Signal,
  Study,
  SuccessCheck,
  TaskReport,
} from "./types.js";

export interface Analysis {
  tasks: TaskReport[];
  ease: { mean: number | null; ratings: number[] };
  signals: (Signal & { taskId: string | null })[];
}

export function checkSuccess(check: SuccessCheck | undefined, interactions: Interaction[], from: number, to: number): boolean | null {
  if (!check || (!check.path && !check.clicked)) return null;
  const inWindow = interactions.filter((i) => i.at >= from && i.at <= to);
  const pathOk =
    !check.path ||
    inWindow.some((i) => (i.type === "page" && i.target.includes(check.path!)) || i.path.includes(check.path!));
  const clickOk =
    !check.clicked ||
    inWindow.some((i) => i.type === "click" && i.target.toLowerCase().includes(check.clicked!.toLowerCase()));
  return pathOk && clickOk;
}

export function taskAt(at: number, tasks: { taskId: string; startedAt: number; endedAt: number }[]): string | null {
  return tasks.find((t) => at >= t.startedAt && at <= t.endedAt)?.taskId ?? null;
}

export function analyze(upload: SessionUpload, study: Study | null): Analysis {
  const interactions = [...(upload.interactions ?? [])].sort((a, b) => a.at - b.at);
  const prompts = new Map((study?.tasks ?? []).map((t) => [t.id, t]));
  const allSignals = upload.signals ?? [];

  const tasks: TaskReport[] = (upload.tasks ?? []).map((t) => {
    const from = t.startedAt;
    const to = t.endedAt ?? upload.durationMs;
    const inTask = interactions.filter((i) => i.at >= from && i.at <= to);
    const verified = checkSuccess(prompts.get(t.taskId)?.success, interactions, from, to);
    let outcome: FinalOutcome = t.outcome;
    if (t.outcome === "completed" && verified === false) outcome = "false-success";

    // Longest gap between interactions inside the task window (task edges count).
    const times = [from, ...inTask.map((i) => i.at), to];
    let longestIdleMs = 0;
    for (let k = 1; k < times.length; k++) longestIdleMs = Math.max(longestIdleMs, times[k] - times[k - 1]);

    const pages: string[] = [];
    for (const i of inTask) {
      const p = i.type === "page" ? i.target : i.path;
      if (p && pages[pages.length - 1] !== p && !pages.includes(p)) pages.push(p);
    }

    return {
      taskId: t.taskId,
      prompt: prompts.get(t.taskId)?.prompt ?? null,
      outcome,
      reported: t.outcome,
      verified,
      ease: validEase(t.ease),
      durationMs: Math.max(0, to - from),
      nudges: t.nudges ?? 0,
      clicks: inTask.filter((i) => i.type === "click").length,
      pages,
      longestIdleMs,
      signals: allSignals.filter((s) => s.at >= from && s.at <= to).map((s) => s.text),
    };
  });

  const ratings = tasks.map((t) => t.ease).filter((e): e is number => e !== null);
  const mean = ratings.length ? Math.round((ratings.reduce((a, b) => a + b, 0) / ratings.length) * 10) / 10 : null;

  return {
    tasks,
    ease: { mean, ratings },
    signals: allSignals.map((s) => ({ ...s, taskId: taskAt(s.at, upload.tasks ?? []) })),
  };
}

function validEase(e: unknown): number | null {
  return typeof e === "number" && Number.isInteger(e) && e >= 1 && e <= 7 ? e : null;
}
