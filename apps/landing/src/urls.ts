// Where the widget and the API live.
//   dev:        widget watch build on :5181, API on :3003
//   production: one Cloudflare Worker serves the site, /z2d.js and the API, so both
//               default to this page's own origin.
// Either can be overridden at build time with VITE_Z2D_WIDGET_URL / VITE_Z2D_API_URL.
const env = import.meta.env;

/** Absolute URL of the widget loader (absolute so the generated snippet works anywhere). */
export const WIDGET_URL: string = new URL(
  env.VITE_Z2D_WIDGET_URL || (env.DEV ? "http://localhost:5181/z2d.js" : "/z2d.js"),
  location.origin,
).href;

/** API base, no trailing slash. */
export const API_URL: string = (env.VITE_Z2D_API_URL || (env.DEV ? "http://localhost:3003" : location.origin)).replace(/\/$/, "");
