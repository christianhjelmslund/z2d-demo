// The AI part of processing, behind one interface. Only the deterministic
// MockSummarizer exists for now: no external AI call. A local or cloud model
// can implement Summarizer later.

import type { Analysis } from "./analyze.js";
import { taskAt } from "./analyze.js";
import type { Quote, SessionUpload, Study } from "./types.js";

export interface SummaryInput {
  upload: SessionUpload;
  study: Study | null;
  analysis: Analysis;
}

export interface Summary {
  summary: string;
  quotes: Quote[];
  themes: string[];
}

export interface Summarizer {
  readonly name: string;
  summarize(input: SummaryInput): Promise<Summary>;
}

const THEME_WORDS: Record<string, string[]> = {
  navigation: ["find", "found", "where", "menu", "look for", "lost", "navigate"],
  expectations: ["expected", "thought", "assumed", "supposed to"],
  confusion: ["confus", "unclear", "don't understand", "not sure", "weird", "why"],
  friction: ["hard", "difficult", "slow", "annoying", "stuck", "couldn't", "can't", "too many"],
  delight: ["easy", "love", "nice", "great", "simple", "quick"],
  trust: ["trust", "safe", "sure if", "worried", "afraid"],
};

function themesOf(text: string): string[] {
  const t = text.toLowerCase();
  return Object.entries(THEME_WORDS)
    .filter(([, words]) => words.some((w) => t.includes(w)))
    .map(([theme]) => theme);
}

/** Pure, deterministic: same input, same output. */
export class MockSummarizer implements Summarizer {
  readonly name = "mock";

  async summarize({ upload, analysis }: SummaryInput): Promise<Summary> {
    const userLines = (upload.transcript ?? []).filter((e) => e.speaker === "user" && e.final && e.text.trim());

    const scored = userLines.map((e, idx) => {
      const words = e.text.trim().split(/\s+/).length;
      const themes = themesOf(e.text);
      return { e, idx, themes, score: themes.length * 10 + Math.min(words, 30) };
    });
    const quotes = scored
      .filter((s) => s.e.text.trim().split(/\s+/).length >= 4)
      .sort((a, b) => b.score - a.score || a.idx - b.idx)
      .slice(0, 3)
      .sort((a, b) => a.e.at - b.e.at)
      .map((s) => ({ text: shortQuote(s.e.text), at: s.e.at, taskId: taskAt(s.e.at, upload.tasks ?? []) }));

    const themeCount = new Map<string, number>();
    for (const s of scored) for (const th of s.themes) themeCount.set(th, (themeCount.get(th) ?? 0) + 1);
    if (analysis.signals.length) themeCount.set("friction", (themeCount.get("friction") ?? 0) + analysis.signals.length);
    const themes = [...themeCount.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([t]) => t).slice(0, 4);

    const t = analysis.tasks;
    const count = (o: string) => t.filter((x) => x.outcome === o).length;
    const parts: string[] = [];
    if (t.length) {
      parts.push(`${count("completed")} of ${t.length} task${t.length === 1 ? "" : "s"} completed`);
      if (count("false-success")) parts.push(`${count("false-success")} reported done but not verified (false success)`);
      if (count("stuck")) parts.push(`${count("stuck")} stuck`);
      if (count("abandoned")) parts.push(`${count("abandoned")} abandoned`);
    } else {
      parts.push("No tasks attempted");
    }
    let summary = parts.join(", ") + ".";
    if (analysis.ease.mean !== null) summary += ` Mean ease ${analysis.ease.mean}/7.`;
    const hardest = [...t].filter((x) => x.ease !== null).sort((a, b) => a.ease! - b.ease!)[0];
    if (hardest && hardest.ease! <= 3) summary += ` Hardest: "${hardest.prompt ?? hardest.taskId}" (${hardest.ease}/7).`;
    if (analysis.signals.length) summary += ` Behaviour: ${analysis.signals.slice(0, 2).map((s) => s.text).join("; ")}.`;
    if (!upload.finished) summary += " The user left before the end.";

    return { summary, quotes, themes };
  }
}

const MAX_QUOTE = 160;

/** Quotes stay short: result.json never carries the transcript. */
export function shortQuote(text: string): string {
  const t = text.replace(/\s+/g, " ").trim();
  if (t.length <= MAX_QUOTE) return t;
  const cut = t.slice(0, MAX_QUOTE);
  return cut.slice(0, cut.lastIndexOf(" ") > 80 ? cut.lastIndexOf(" ") : MAX_QUOTE).replace(/[,;:.\s]+$/, "") + "…";
}
