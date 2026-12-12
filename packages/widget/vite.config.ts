import { defineConfig, build, type Plugin } from "vite";
import { resolve } from "node:path";
import { readdirSync } from "node:fs";
import { buildTokenCss } from "./src/ui/tokens";
import { BASE_CSS } from "./src/ui/styles";
import { ORB_CSS, ORB_SESSION_CSS } from "./src/ui/orb";
import { PANEL_CSS } from "./src/ui/panel/styles";

// Design tokens → one `:host { … }` rule, only the variables our styles use.
// The loader gets what its own styles use; the session chunk adds the rest.
const TOKEN_CSS = JSON.stringify(buildTokenCss([BASE_CSS, ORB_CSS]));
const TOKEN_CSS_SESSION = JSON.stringify(buildTokenCss([ORB_SESSION_CSS, PANEL_CSS], [BASE_CSS, ORB_CSS]));

const entry = resolve(__dirname, "src/index.ts");
const sessionEntry = resolve(__dirname, "src/ui/panel/entry.ts");
const outDir = resolve(__dirname, "dist");

/** Every source file, so `vite build --watch` also rebuilds the session chunk. */
function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((d) =>
    d.isDirectory() ? sources(resolve(dir, d.name)) : /\.ts$/.test(d.name) ? [resolve(dir, d.name)] : [],
  );
}

/** Minified JS only keeps newlines inside template literals (our CSS/HTML): drop their indentation. */
const squeeze = (): Plugin => ({
  name: "z2d-squeeze-templates",
  apply: "build",
  renderChunk: (code) => ({ code: code.replace(/\n[ \t]+/g, "\n"), map: null }),
});

/**
 * The session chunk (panel UI + session engine) is a second IIFE,
 * dist/z2d-session.js, that the loader injects after the person clicks Start.
 * IIFE can't code-split, so it's built separately, right after the loader.
 */
function sessionChunk(): Plugin {
  let out = outDir;
  return {
    name: "z2d-session-chunk",
    apply: "build",
    configResolved(c) {
      out = c.build.outDir;
    },
    buildStart() {
      for (const f of sources(resolve(__dirname, "src"))) this.addWatchFile(f);
      for (const f of sources(resolve(__dirname, "../design-system")).filter((f) => !f.includes("node_modules"))) this.addWatchFile(f);
    },
    async writeBundle() {
      await build({
        configFile: false,
        logLevel: "warn",
        define: { __Z2D_DEV_CHUNK__: '""', __Z2D_TOKEN_CSS__: TOKEN_CSS, __Z2D_TOKEN_CSS_SESSION__: TOKEN_CSS_SESSION },
        plugins: [squeeze()],
        build: {
          outDir: out,
          emptyOutDir: false,
          watch: null,
          lib: { entry: sessionEntry, name: "Z2DSession", formats: ["iife"], fileName: () => "z2d-session.js" },
        },
      });
    },
  };
}

// Build: dist/z2d.js (the small loader customers paste) + dist/z2d-session.js (lazy).
// Dev: serves apps/demo as a stand-in customer site, with the widget source hot-reloaded into it.
export default defineConfig(({ command }) => ({
  root: resolve(__dirname, "../../apps/demo"),
  server: { port: 5180 },
  define: {
    __Z2D_TOKEN_CSS__: TOKEN_CSS,
    __Z2D_TOKEN_CSS_SESSION__: TOKEN_CSS_SESSION,
    // In dev the loader imports the session entry as an ES module instead of injecting the built chunk.
    __Z2D_DEV_CHUNK__: JSON.stringify(command === "serve" ? `/@fs${sessionEntry}` : ""),
  },
  plugins: [
    {
      name: "z2d-demo-entry",
      transformIndexHtml: (html: string) => html.replace("%Z2D_ENTRY%", `/@fs${entry}`),
    },
    squeeze(),
    sessionChunk(),
  ],
  build: {
    outDir,
    emptyOutDir: true,
    lib: { entry, name: "Z2D", formats: ["iife"], fileName: () => "z2d.js" },
  },
}));
