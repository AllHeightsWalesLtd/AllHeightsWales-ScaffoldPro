import { defineConfig, devices } from "@playwright/test";

/**
 * E2E smoke test config. Builds and serves the app, then drives a real browser
 * through the primary auth flow. Uses the pre-installed Chromium in this
 * environment (PLAYWRIGHT_BROWSERS_PATH) — no download required.
 */
export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: 0,
  workers: 1,
  reporter: [["list"]],
  use: {
    baseURL: "http://127.0.0.1:3100",
    trace: "off",
  },
  projects: [
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
        // Use the environment's pre-installed Chromium (no download needed).
        // Override via PLAYWRIGHT_CHROMIUM_EXECUTABLE if running elsewhere.
        launchOptions: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE
          ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE }
          : {},
      },
    },
  ],
  webServer: {
    command: "npm run start -- --port 3100",
    url: "http://127.0.0.1:3100/login",
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
});
