import { defineConfig } from "vite";
import { resolve } from "node:path";

// Landing page + results page. Build-time settings:
//   VITE_Z2D_WIDGET_URL  widget loader URL (default: the widget's watch build on :5181)
//   VITE_Z2D_API_URL     backend base URL (default: http://localhost:3003)
export default defineConfig({
  server: { port: 3002, strictPort: true },
  preview: { port: 3002, strictPort: true },
  build: {
    rollupOptions: {
      input: {
        index: resolve(__dirname, "index.html"),
        results: resolve(__dirname, "results.html"),
      },
    },
  },
});
