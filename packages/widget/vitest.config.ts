import { defineConfig } from "vitest/config";

// Separate from vite.config.ts, whose root is the demo app.
export default defineConfig({
  test: {
    root: __dirname,
    include: ["src/**/*.test.ts"],
    environment: "happy-dom",
  },
});
