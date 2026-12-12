// Interface between the loader (invite/consent shell, always loaded) and the
// lazy session chunk (panel UI + session engine, loaded after Start).
// Types only: nothing here ships twice.

import type { WidgetConfig } from "./config";
import type { Orb, Mood } from "./orb";
import type { icons } from "./icons";
import type { motion } from "./tokens";

export interface UiHost {
  config: WidgetConfig;
  /** Answers from the profile step; empty when skipped or not asked. */
  profile: Record<string, string>;
  shadow: ShadowRoot;
  icons: typeof icons;
  motion: typeof motion;
  createOrb(size: "sm" | "md" | "lg", mood?: Mood): Orb;
  /** Replace the card's content, animating its height. Returns the new view element. */
  swap(build: (view: HTMLElement) => void, opts?: { focus?: boolean; className?: string }): HTMLElement;
  /** Polite screen-reader announcement. */
  announce(message: string): void;
  minimize(): void;
  readonly minimized: boolean;
  /** The bubble's orb, so the panel can keep it alive while minimised. */
  bubbleOrb: Orb;
  setBubbleBadge(html: string): void;
  /** Close the widget for good. completed: don't invite this person again soon. */
  finish(opts: { completed: boolean }): void;
}

export interface SessionChunk {
  /** data-ask profile step. Calls done with the answers ({} when skipped). */
  mountProfile(host: UiHost, done: (profile: Record<string, string>) => void): void;
  /** Mount the session panel into the card and start. Returns a disposer. */
  mountSession(host: UiHost): { end(): void };
}

declare global {
  interface Window {
    __z2d_session?: SessionChunk;
  }
}
