import { defineConfig, devices } from "@playwright/test";

// The GitHub Pages preview, built with `npm run build:pages` in apps/web and served like Pages serves it.
const port = Number(process.env.PAGES_PORT ?? 4173);

export default defineConfig({
  testDir: "./tests",
  testMatch: /preview\.spec\.ts/,
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  timeout: 120_000,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    ...devices["Desktop Chrome"],
    baseURL: `http://localhost:${port}/carevoice/`,
    trace: "retain-on-failure",
  },
  webServer: {
    command: "node pages-server.mjs",
    url: `http://localhost:${port}/carevoice/`,
    reuseExistingServer: !process.env.CI,
    env: { PAGES_PORT: String(port) },
  },
});
