/** One prefixed warning helper: the widget never throws into the host page, it warns. */
export const warn = (...args: unknown[]) => console.warn("[z2d]", ...args);
