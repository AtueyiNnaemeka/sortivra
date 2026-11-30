import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  build: {
    target: "es2020",
    // three + R3F are reached only through the lazy import in three/SceneHost.tsx and Recharts only
    // through the lazy Insights route, so Rollup keeps both out of the entry chunk. (A manualChunks
    // rule here would pull shared helpers into the vendor chunk and make the entry preload it.)
    chunkSizeWarningLimit: 1000,
  },
  test: { environment: "jsdom", globals: true, setupFiles: ["./src/test/setup.ts"], include: ["src/**/*.test.{ts,tsx}"] },
});
