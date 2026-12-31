import { defineConfig } from "@playwright/test";

const port = 3105;

/** Takes the website's pictures on a throwaway site: `npm run pictures`. */
export default defineConfig({
  testDir: ".",
  testMatch: "take-pictures.ts",
  reporter: "list",
  use: {
    baseURL: `http://localhost:${port}`,
    // As sharp as on a phone
    deviceScaleFactor: 2,
    viewport: { width: 390, height: 760 },
    launchOptions: { executablePath: process.env.CHROMIUM_PATH },
  },
  webServer: {
    command: `node tests/browser/serve.ts pictures ${port}`,
    cwd: "../..",
    url: `http://localhost:${port}/sign-in`,
    gracefulShutdown: { signal: "SIGTERM", timeout: 10_000 },
  },
});
