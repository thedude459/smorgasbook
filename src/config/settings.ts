/** Which database to use, and where it is. */
export type DatabaseSettings =
  { kind: "postgres"; url: string } | { kind: "sqlite"; path: string };

/** What the host chose, after checking. */
export interface Settings {
  database: DatabaseSettings;
  /** Where people reach the site, without a slash at the end. */
  siteUrl: string;
  /** Lets the host create the first account, or `null` if not set. */
  setupCode: string | null;
  /** Whether a proxy reports visitors' real network addresses. */
  behindProxy: boolean;
}

type Env = Readonly<Record<string, string | undefined>>;

/** A setting the host has to fix before the app can run. */
export class SettingsError extends Error {
  override readonly name = "SettingsError";

  /** @param problem - must not repeat the value, which may hold a password */
  constructor(
    readonly setting: string,
    problem: string,
    options?: ErrorOptions,
  ) {
    super(`${setting}: ${problem}`, options);
  }
}

/**
 * Reads and checks the app's settings.
 *
 * @param env - usually `process.env`
 * @throws SettingsError naming the setting to fix
 */
export function readSettings(env: Env): Settings {
  return {
    database: readDatabase(env),
    siteUrl: readSiteUrl(env),
    setupCode: readSetupCode(env),
    behindProxy: readBehindProxy(env),
  };
}

function readSiteUrl(env: Env): string {
  const onVercel =
    env.VERCEL_ENV === "production"
      ? env.VERCEL_PROJECT_PRODUCTION_URL
      : env.VERCEL_URL;
  const value = env.SITE_URL?.trim() || (onVercel && `https://${onVercel}`);
  if (!value) {
    throw new SettingsError(
      "SITE_URL",
      "is missing. Use the address people type to reach the site, such as https://recipes.example.com",
    );
  }
  const url = URL.canParse(value) ? new URL(value) : null;
  if (
    !url ||
    !/^https?:$/.test(url.protocol) ||
    url.href !== `${url.origin}/`
  ) {
    throw new SettingsError(
      "SITE_URL",
      "must be only an address, such as https://recipes.example.com",
    );
  }
  const onThisComputer = ["localhost", "127.0.0.1"].includes(url.hostname);
  if (url.protocol === "http:" && !onThisComputer) {
    throw new SettingsError(
      "SITE_URL",
      "must start with https://, or anyone on the same network could read passwords.",
    );
  }
  return url.origin;
}

function readSetupCode(env: Env): string | null {
  const value = env.SETUP_CODE?.trim() ?? "";
  if (value === "") return null;
  if (value.length < 16 || new Set(value).size < 8) {
    throw new SettingsError(
      "SETUP_CODE",
      "is too easy to guess. Use at least 16 random characters.",
    );
  }
  return value;
}

function readBehindProxy(env: Env): boolean {
  if (env.VERCEL) return true;
  const value = env.BEHIND_PROXY?.trim() || "no";
  if (value !== "yes" && value !== "no") {
    throw new SettingsError("BEHIND_PROXY", "must be yes or no.");
  }
  return value === "yes";
}

function readDatabase(env: Env): DatabaseSettings {
  const value = env.DATABASE_URL?.trim() ?? "";
  if (value === "") {
    throw new SettingsError(
      "DATABASE_URL",
      "is missing. Use postgres://… or, except on Vercel, file:/data/cookbook.db",
    );
  }
  if (/^postgres(ql)?:/.test(value)) {
    if (!URL.canParse(value)) {
      throw new SettingsError(
        "DATABASE_URL",
        "is not a valid address. Special characters in the password, such as @ or /, must be written as %40 or %2F.",
      );
    }
    return { kind: "postgres", url: requireEncryption(new URL(value)) };
  }
  if (value.startsWith("file:")) {
    if (env.VERCEL) {
      throw new SettingsError(
        "DATABASE_URL",
        "cannot be a file on Vercel, which has no permanent disk. Use a Postgres database.",
      );
    }
    return { kind: "sqlite", path: readPath(value) };
  }
  throw new SettingsError(
    "DATABASE_URL",
    "must start with postgres:// or file:",
  );
}

/**
 * Makes the connection to a database encrypted, and checks that it is the right
 * server. A database on the same computer, or beside the app in Docker, needs
 * neither, because nothing travels over a network others share.
 *
 * Set here, not left to the database library, because "require" means different
 * things in different versions of it.
 */
function requireEncryption(url: URL): string {
  const mode = url.searchParams.get("sslmode");
  const isNearby =
    /^(127\.\d+\.\d+\.\d+|\[::1\]|[^.:]*)$/.test(url.hostname) &&
    !url.searchParams.has("host");
  if (isNearby && (mode === null || mode === "disable")) return url.href;
  if (mode === "disable" || mode === "no-verify") {
    throw new SettingsError(
      "DATABASE_URL",
      `must not have sslmode=${mode}. Recipes and passwords would cross the network unprotected. Use sslmode=verify-full.`,
    );
  }
  for (const weaker of ["ssl", "uselibpqcompat"]) {
    url.searchParams.delete(weaker);
  }
  url.searchParams.set("sslmode", "verify-full");
  return url.href;
}

/** Accepts `file:/data/x.db`, `file:///data/x.db` and `file:./x.db`. */
function readPath(value: string): string {
  const path = value.slice("file:".length).replace(/^\/\/(?=\/)/, "");
  if (path === "" || path.startsWith("//") || path.endsWith("/")) {
    throw new SettingsError(
      "DATABASE_URL",
      "must name a file, such as file:/data/cookbook.db",
    );
  }
  return path;
}
