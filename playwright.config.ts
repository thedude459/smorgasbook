import { defineConfig, devices } from "@playwright/test";

const databases = [
  { name: "sqlite", port: 3101 },
  // Skipped without a server, except in CI, where it must be there.
  ...(process.env.TEST_POSTGRES_URL || process.env.CI
    ? [{ name: "postgres", port: 3102 }]
    : []),
  // To see what still works without one
  { name: "no-database", port: 3103 },
];

export default defineConfig({
  testDir: "tests/browser",
  forbidOnly: !!process.env.CI,
  reporter: "list",
  use: {
    ...devices["Desktop Chrome"],
    // The narrowest phone we support (QUA-1)
    viewport: { width: 360, height: 740 },
    // For computers that have a browser but cannot download Playwright's
    launchOptions: { executablePath: process.env.CHROMIUM_PATH },
  },
  projects: databases.map(({ name, port }) => ({
    name,
    testMatch: name === "no-database" ? /no-database/ : /accounts/,
    use: { baseURL: `http://localhost:${port}` },
  })),
  webServer: databases.map(({ name, port }) => ({
    command: `node tests/browser/serve.ts ${name} ${port}`,
    url: `http://localhost:${port}/sign-in`,
    gracefulShutdown: { signal: "SIGTERM", timeout: 10_000 },
  })),
});
