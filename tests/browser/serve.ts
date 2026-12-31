import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { cardAnswer } from "../pictures/card.ts";
import { runReaderStandIn } from "./reader-stand-in.ts";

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

// One site has no AI model, as many will not.
const hasReader = kind !== "postgres";
const readerPort = Number(port) + 100;
const answers = kind === "pictures" ? { 1: cardAnswer } : undefined;
const reader = hasReader ? runReaderStandIn(readerPort, answers) : null;
const readerSettings = {
  READER: "openai-compatible",
  READER_MODEL: "made-up",
  READER_BASE_URL: `http://localhost:${readerPort}/v1`,
};

const settings = {
  DATABASE_URL: database.url,
  SITE_URL: `http://localhost:${port}`,
  // While it is set, the sign-in page may ask whether the site is new.
  SETUP_CODE: kind === "no-database" ? "" : "only-for-browser-tests",
  ...(hasReader ? readerSettings : {}),
};
// The image has these already.
const scans = { SCAN_STORE: "folder", SCAN_FOLDER: join(folder, "scans") };
const image = process.env.TEST_IMAGE;
const app = image
  ? spawn("docker", inDocker(image), { stdio: "inherit" })
  : spawn(
      process.execPath,
      ["node_modules/next/dist/bin/next", "start", "--port", port!],
      { stdio: "inherit", env: { ...process.env, ...settings, ...scans } },
    );

/** As strict as in `docker/compose.yaml`. */
function inDocker(name: string): string[] {
  const { DATABASE_URL, ...others } = settings;
  const environment = {
    ...others,
    PORT: port,
    // A file goes where the image keeps it.
    ...(DATABASE_URL.startsWith("file:") ? {} : { DATABASE_URL }),
  };
  return [
    ...["run", "--rm", "--init", "--network=host"],
    ...["--read-only", "--tmpfs=/tmp", "--cap-drop=ALL"],
    "--security-opt=no-new-privileges:true",
    ...Object.entries(environment).map(([key, value]) => `-e${key}=${value}`),
    name,
  ];
}

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => app.kill(signal));
}
app.on("exit", () => {
  reader?.close();
  void database.drop().finally(() => {
    rmSync(folder, { recursive: true });
    process.exit();
  });
});
