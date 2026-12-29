import { defineConfig, devices } from "@playwright/test";

const everySite = [
  { name: "sqlite", port: 3101 },
  // Skipped without a server, except in CI, where it must be there.
  ...(process.env.TEST_POSTGRES_URL || process.env.CI
    ? [{ name: "postgres", port: 3102 }]
    : []),
  // The browser engine of every iPhone. CI always has it.
  ...(process.env.TEST_WEBKIT || process.env.CI
    ? [{ name: "iphone", port: 3104 }]
    : []),
  // To see what still works without a database
  { name: "no-database", port: 3103 },
];

// CI gives each part a computer of its own. A new site belongs to "others", so
// that none can be left out by mistake.
const apart = ["postgres", "iphone"];
const part = process.env.TEST_PART;
const sites = everySite.filter(
  ({ name }) =>
    !part || (part === "others" ? !apart.includes(name) : name === part),
);

const iphone = { ...devices["iPhone SE (3rd gen)"], launchOptions: {} };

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
  projects: sites.flatMap(({ name, port }) => {
    const use = {
      ...(name === "iphone" ? iphone : {}),
      baseURL: `http://localhost:${port}`,
    };
    if (name === "no-database") return { name, use, testMatch: /no-database/ };
    return [
      { name, use, testMatch: /accounts/ },
      // Uses the host's account, which the story above creates.
      {
        name: `${name}-recipes`,
        use,
        // Every other file, so that a new one cannot be forgotten
        testIgnore: /accounts|no-database/,
        dependencies: [name],
      },
    ];
  }),
  webServer: sites.map(({ name, port }) => ({
    command: `node tests/browser/serve.ts ${name} ${port}`,
    url: `http://localhost:${port}/sign-in`,
    gracefulShutdown: { signal: "SIGTERM", timeout: 10_000 },
  })),
});
