import { defineConfig } from "@playwright/test";

/**
 * Needs the API on :8000 (`make run`, with data loaded via `make setup`).
 * The Vite dev server is started for you. Uses the installed Google Chrome, so no browser download is needed.
 * prefers-reduced-motion is emulated per test (page.emulateMedia): it uses the static (no WebGL) tier, which is deterministic
 * and fast in headless software rendering; the 3D scene is covered separately by the manual FPS checks.
 */
// Set both to test a deployed copy: E2E_BASE_URL (site) and E2E_API_URL (ends in /api/v1).
const live = process.env.E2E_BASE_URL;

export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  fullyParallel: false,
  workers: 1,
  reporter: [["list"]],
  use: {
    baseURL: live ?? "http://localhost:5173",
    channel: "chrome",
    headless: true,
    viewport: { width: 1280, height: 860 },
    screenshot: "only-on-failure",
  },
  webServer: live ? undefined : { command: "npm run dev -- --port 5173 --strictPort", url: "http://localhost:5173", reuseExistingServer: true, timeout: 60_000 },
});
