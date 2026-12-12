import { defineConfig } from "vite";
import { resolve } from "node:path";

const entry = resolve(__dirname, "src/index.ts");

// Build: one self-contained IIFE, dist/z2d.js, the file customers load via a <script> tag.
// Dev: serves apps/demo as a stand-in customer site, with the widget source hot-reloaded into it.
export default defineConfig({
  root: resolve(__dirname, "../../apps/demo"),
  server: { port: 5180 },
  plugins: [
    {
      name: "z2d-demo-entry",
      transformIndexHtml: (html) => html.replace("%Z2D_ENTRY%", `/@fs${entry}`),
    },
  ],
  build: {
    outDir: resolve(__dirname, "dist"),
    emptyOutDir: true,
    lib: { entry, name: "Z2D", formats: ["iife"], fileName: () => "z2d.js" },
  },
});
