// "Not now" and "already done" memory. localStorage can throw (privacy modes,
// sandboxed iframes): every access is guarded and failure means "not snoozed".

const DAY = 86_400_000;
const key = (project: string) => `z2d:snooze:${project}`;

export function isSnoozed(project: string): boolean {
  try {
    const until = Number(localStorage.getItem(key(project)));
    return Number.isFinite(until) && until > Date.now();
  } catch {
    return false;
  }
}

export function snooze(project: string, days: number): void {
  try {
    if (days > 0) localStorage.setItem(key(project), String(Date.now() + days * DAY));
  } catch {
    /* ignore */
  }
}

export function clearSnooze(project: string): void {
  try {
    localStorage.removeItem(key(project));
  } catch {
    /* ignore */
  }
}
