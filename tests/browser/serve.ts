import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

/** Runs the built app on an empty database, until Playwright stops it. */

const [kind, port] = process.argv.slice(2);
const folder = mkdtempSync(join(tmpdir(), "smorgasbook-"));
const drop = async () => {};
const database =
  kind === "postgres"
    ? await openPostgres()
    : kind === "no-database"
      ? { url: "postgres://nobody@127.0.0.1:1/unreachable", drop }
      : { url: `file:${folder}/cookbook.db`, drop };

/** Loaded only when used, because it insists on a Postgres server in CI. */
async function openPostgres() {
  const { createTestDatabase } = await import("../contract/test-postgres.ts");
  return createTestDatabase();
}

const app = spawn(
  process.execPath,
  ["node_modules/next/dist/bin/next", "start", "--port", port!],
  {
    stdio: "inherit",
    env: {
      ...process.env,
      DATABASE_URL: database.url,
      SITE_URL: `http://localhost:${port}`,
      // While it is set, the sign-in page may ask whether the site is new.
      SETUP_CODE: kind === "no-database" ? "" : "only-for-browser-tests",
    },
  },
);
for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => app.kill(signal));
}
app.on("exit", () => {
  void database.drop().finally(() => {
    rmSync(folder, { recursive: true });
    process.exit();
  });
});
