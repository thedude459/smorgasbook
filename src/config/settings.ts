/** Which database to use, and where it is. */
export type DatabaseSettings =
  { kind: "postgres"; url: string } | { kind: "sqlite"; path: string };

/** What the host chose, after checking. */
export interface Settings {
  database: DatabaseSettings;
}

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
export function readSettings(
  env: Readonly<Record<string, string | undefined>>,
): Settings {
  return { database: readDatabase(env) };
}

function readDatabase(
  env: Readonly<Record<string, string | undefined>>,
): DatabaseSettings {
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
    return { kind: "postgres", url: value };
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
