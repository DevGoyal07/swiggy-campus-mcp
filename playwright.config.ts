import { defineConfig } from "@playwright/test";

/** Tests the exact command used for the demo (npm run demo). It never contacts Swiggy or Gemini. */
export default defineConfig({
  testDir: "tests",
  testMatch: "**/*.spec.ts",
  workers: 1,
  timeout: 90_000, // The whole journey must fit in the 90-second demo.
  reporter: "list",
  use: {
    baseURL: "http://localhost:3000",
    channel: "chrome", // Uses the installed browser, so nothing needs downloading.
    viewport: { width: 1920, height: 1080 },
    launchOptions: { args: ["--enable-unsafe-swiftshader"] },
    screenshot: "only-on-failure",
  },
  webServer: {
    command: "node scripts/demo.mjs",
    url: "http://localhost:3000",
    timeout: 240_000, // It may have to build first.
    reuseExistingServer: false, // Never test against a server that might be live.
  },
});
