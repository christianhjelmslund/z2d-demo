// Loads the session chunk (panel UI + session engine) only when needed.
// Build: a second IIFE, z2d-session.js, next to z2d.js (see vite.config.ts).
// Dev server: the same entry as an ES module, via a path vite.config defines.

import type { SessionChunk } from "./types";

declare const __Z2D_DEV_CHUNK__: string;

let pending: Promise<SessionChunk> | null = null;

export function loadSessionChunk(base: string): Promise<SessionChunk> {
  if (window.__z2d_session) return Promise.resolve(window.__z2d_session);
  if (pending) return pending;
  pending = new Promise<SessionChunk>((resolve, reject) => {
    const done = () => (window.__z2d_session ? resolve(window.__z2d_session) : reject(new Error("session chunk missing")));
    if (__Z2D_DEV_CHUNK__) {
      import(/* @vite-ignore */ __Z2D_DEV_CHUNK__).then(done, reject);
      return;
    }
    const s = document.createElement("script");
    s.src = new URL("z2d-session.js", base).href;
    s.async = true;
    s.onload = done;
    s.onerror = () => reject(new Error("could not load " + s.src));
    document.head.appendChild(s);
  }).catch((err) => {
    pending = null; // allow a retry
    throw err;
  });
  return pending;
}
