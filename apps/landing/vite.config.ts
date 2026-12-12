import { defineConfig } from "vite";

// Landing page. The colour preview loads the real widget build; point it elsewhere with
// VITE_Z2D_WIDGET_URL (default: the widget's watch build on :5181).
export default defineConfig({
  server: { port: 3002, strictPort: true },
  preview: { port: 3002, strictPort: true },
});
