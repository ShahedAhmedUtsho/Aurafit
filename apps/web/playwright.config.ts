import { defineConfig } from "@playwright/test";

/**
 * End-to-end tests against the real stack (web + API + database).
 * Needs Postgres running and seeded: docker compose up -d db && npm run db:seed.
 * Starts `npm run dev` unless it is already running.
 *
 * Uses the Chrome installed on this machine (no browser download). Set
 * PW_CHANNEL=chromium after `npx playwright install chromium` to use Playwright's own.
 */
export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 60_000,
  // The first page loads on a freshly started dev server compile on demand and can be slow.
  expect: { timeout: 15_000 },
  reporter: [["list"]],
  globalSetup: "./e2e/global-setup.ts",
  globalTeardown: "./e2e/global-teardown.ts",
  use: {
    baseURL: "http://localhost:3000",
    channel: process.env.PW_CHANNEL ?? "chrome",
    // A phone-sized screen: the workout screen is designed for one.
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    trace: "retain-on-failure",
  },
  webServer: {
    command: "npm run dev",
    cwd: "../..",
    url: "http://localhost:3000/login",
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
