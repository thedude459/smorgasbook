/** Which database to use, and where it is. */
export type DatabaseSettings =
  { kind: "postgres"; url: string } | { kind: "sqlite"; path: string };

/** Where scans are kept, and how to get in. */
export type ScanSettings =
  | { kind: "folder"; path: string }
  | {
      kind: "s3";
      bucket: string;
      region: string;
      /** The service's address, or `null` for AWS itself. */
      endpoint: string | null;
      /** `null` to use the role that AWS gives to the computer. */
      keys: { accessKeyId: string; secretAccessKey: string } | null;
    }
  | { kind: "vercel-blob"; access: { storeId: string } | { token: string } };

/** Which AI model reads scans, and how to get in. */
export type ReaderSettings =
  | { kind: "anthropic"; model: string; apiKey: string }
  | {
      kind: "openai-compatible";
      model: string;
      baseUrl: string;
      /**
       * `null` for a model at home that needs none. With `"vercel"`, Vercel
       * says who the project is, so that there is no key to leak.
       */
      apiKey: string | { from: "vercel" } | null;
      /** Whether the service may learn from what it is sent. */
      mayTrain: boolean;
    };

/** What the host chose, after checking. */
export interface Settings {
  database: DatabaseSettings;
  /** `null` if recipes on this site have no scans. */
  scans: ScanSettings | null;
  /** `null` if no AI model reads scans (IMP-9). */
  reader: ReaderSettings | null;
  /** How often each person may have it read photos (HOST-8). */
  importsPerDay: number;
  /** How long reading may take. A model at home can be slow (QUA-5). */
  readingLimitMs: number;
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
  readonly setting: string;

  /** @param problem - must not repeat the value, which may hold a password */
  constructor(setting: string, problem: string, options?: ErrorOptions) {
    super(`${setting}: ${problem}`, options);
    this.setting = setting;
  }
}

/**
 * Reads and checks the app's settings.
 *
 * @param env - usually `process.env`
 * @throws SettingsError naming the setting to fix
 */
export function readSettings(env: Env): Settings {
  const scans = readScanSettings(env);
  const reader = readReaderSettings(env);
  if (reader && !scans) {
    throw new SettingsError(
      "SCAN_STORE",
      "is missing. READER needs a place to keep the photos it reads.",
    );
  }
  return {
    database: readDatabase(env),
    scans,
    reader,
    importsPerDay: readImportsPerDay(env),
    // Vercel stops everything after 5 minutes.
    readingLimitMs: (env.VERCEL ? 4.5 : 30) * 60_000,
    siteUrl: readSiteUrl(env),
    setupCode: readSetupCode(env),
    behindProxy: readBehindProxy(env),
  };
}

function readImportsPerDay(env: Env): number {
  const value = env.IMPORTS_PER_DAY?.trim() || "20";
  const number = /^\d{1,4}$/.test(value) ? Number(value) : 0;
  if (number > 0) return number;
  throw new SettingsError(
    "IMPORTS_PER_DAY",
    "must be a whole number from 1 to 9999. To have nothing read, use READER=none.",
  );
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

/** Everyone could read this one in our README until 0.4.0. */
const OLD_EXAMPLE = "choose-16-or-more-characters";

function readSetupCode(env: Env): string | null {
  const value = env.SETUP_CODE?.trim() ?? "";
  if (value === "") return null;
  const isWeak = value.length < 16 || new Set(value).size < 8;
  if (isWeak || value === OLD_EXAMPLE) {
    throw new SettingsError(
      "SETUP_CODE",
      "is too easy to guess. Use at least 16 random characters.",
    );
  }
  return value;
}

function readBehindProxy(env: Env): boolean {
  return Boolean(env.VERCEL) || readYesOrNo(env, "BEHIND_PROXY");
}

/** Reads a setting that is "no" unless the host says otherwise. */
function readYesOrNo(env: Env, setting: string): boolean {
  const value = env[setting]?.trim() || "no";
  if (value !== "yes" && value !== "no") {
    throw new SettingsError(setting, "must be yes or no.");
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
  const isNearby = hasNearbyHost(url) && !url.searchParams.has("host");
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

/**
 * Whether it is on this computer, or has a one-word name as in Docker, which
 * also has a name for the computer it runs on.
 */
export function hasNearbyHost(url: URL): boolean {
  return /^(host\.docker\.internal|127\.\d+\.\d+\.\d+|\[::1\]|[^.:]*)$/.test(
    url.hostname,
  );
}

/**
 * Reads and checks only where scans are kept.
 *
 * @returns `null` if recipes on this site have no scans
 * @throws SettingsError naming the setting to fix
 */
export function readScanSettings(env: Env): ScanSettings | null {
  const value = env.SCAN_STORE?.trim() ?? "";
  switch (value) {
    case "":
      return null;
    case "folder":
      return readFolder(env);
    case "s3":
      return readS3(env);
    case "vercel-blob":
      return readVercelBlob(env);
    default:
      throw new SettingsError(
        "SCAN_STORE",
        "must be vercel-blob, s3 or folder. Leave it out to do without scans.",
      );
  }
}

function readFolder(env: Env): ScanSettings {
  if (env.VERCEL) {
    throw new SettingsError(
      "SCAN_STORE",
      "cannot be a folder on Vercel, which has no permanent disk. Use vercel-blob or s3.",
    );
  }
  const path = env.SCAN_FOLDER?.trim();
  if (!path) {
    throw new SettingsError(
      "SCAN_FOLDER",
      "is missing. Name a folder for the scans, such as /data/scans",
    );
  }
  return { kind: "folder", path };
}

function readS3(env: Env): ScanSettings {
  const bucket = env.S3_BUCKET?.trim();
  if (!bucket) {
    throw new SettingsError("S3_BUCKET", "is missing. Name the bucket.");
  }
  const endpoint = readEndpoint(env);
  const region = env.S3_REGION?.trim() || (endpoint && "auto");
  if (!region) {
    throw new SettingsError(
      "S3_REGION",
      "is missing. Use the bucket's region, such as eu-west-1",
    );
  }
  return { kind: "s3", bucket, region, endpoint, keys: readKeys(env) };
}

function readEndpoint(env: Env): string | null {
  return readAddress(env, "S3_ENDPOINT", {
    example: "https://s3.example.com",
    contents: "scans",
  });
}

/** Reads the address of a service that is sent private things. */
function readAddress(
  env: Env,
  setting: string,
  { example, contents }: { example: string; contents: string },
): string | null {
  const value = env[setting]?.trim();
  if (!value) return null;
  const url = URL.canParse(value) ? new URL(value) : null;
  if (!url || !/^https?:$/.test(url.protocol) || url.username || url.search) {
    throw new SettingsError(
      setting,
      `must be only an address, such as ${example}`,
    );
  }
  if (url.protocol === "http:" && !hasNearbyHost(url)) {
    throw new SettingsError(
      setting,
      `must start with https://, or ${contents} would cross the network unprotected.`,
    );
  }
  return url.href;
}

function readKeys(
  env: Env,
): { accessKeyId: string; secretAccessKey: string } | null {
  const accessKeyId = env.S3_ACCESS_KEY_ID?.trim();
  const secretAccessKey = env.S3_SECRET_ACCESS_KEY?.trim();
  if (accessKeyId && secretAccessKey) return { accessKeyId, secretAccessKey };
  // On AWS the computer can have a role, which is safer than keys. Nowhere else.
  const mayHaveRole = !env.S3_ENDPOINT?.trim() && !env.VERCEL;
  if (!accessKeyId && !secretAccessKey && mayHaveRole) return null;
  throw new SettingsError(
    accessKeyId ? "S3_SECRET_ACCESS_KEY" : "S3_ACCESS_KEY_ID",
    "is missing. The bucket needs both parts of a key.",
  );
}

function readVercelBlob(env: Env): ScanSettings {
  // Vercel gives a second store in a project a name of its own choosing, so the
  // host can say which one to use.
  const chosen = env.SCAN_BLOB_STORE_ID?.trim();
  if (chosen && !/^(store_)?[a-z0-9]+$/i.test(chosen)) {
    throw new SettingsError(
      "SCAN_BLOB_STORE_ID",
      "must be only the id of a Blob store, such as store_abc123",
    );
  }
  const storeId = chosen || env.BLOB_STORE_ID?.trim();
  const token = env.BLOB_READ_WRITE_TOKEN?.trim();
  // Only Vercel can prove who the project is. That is safer than a token,
  // which works for anyone who gets hold of it.
  if (storeId && env.VERCEL)
    return { kind: "vercel-blob", access: { storeId } };
  if (token) return { kind: "vercel-blob", access: { token } };
  throw new SettingsError(
    env.VERCEL ? "BLOB_STORE_ID" : "BLOB_READ_WRITE_TOKEN",
    env.VERCEL
      ? "is missing. Connect a private Blob store to the project in Vercel, then deploy again. If its settings have other names, put the store's id in SCAN_BLOB_STORE_ID."
      : "is missing. Copy it from the Blob store in Vercel.",
  );
}

/**
 * Reads and checks only which AI model reads scans.
 *
 * @returns `null` if there is none
 * @throws SettingsError naming the setting to fix
 */
export function readReaderSettings(env: Env): ReaderSettings | null {
  const kind = env.READER?.trim() || "none";
  if (kind === "none") return null;
  if (kind !== "anthropic" && kind !== "openai-compatible") {
    throw new SettingsError(
      "READER",
      "must be anthropic, openai-compatible or none.",
    );
  }
  const model = env.READER_MODEL?.trim();
  if (!model) {
    throw new SettingsError(
      "READER_MODEL",
      "is missing. Use the service's own name for a model that can read pictures.",
    );
  }
  return kind === "anthropic"
    ? readAnthropic(env, model)
    : readOpenAiCompatible(env, model);
}

function readAnthropic(env: Env, model: string): ReaderSettings {
  if (env.READER_BASE_URL?.trim()) {
    throw new SettingsError(
      "READER_BASE_URL",
      "is only for READER=openai-compatible. Remove it, or change READER.",
    );
  }
  const apiKey = env.READER_API_KEY?.trim();
  if (!apiKey) throw missingReaderKey();
  return { kind: "anthropic", model, apiKey };
}

function readOpenAiCompatible(env: Env, model: string): ReaderSettings {
  const baseUrl = readAddress(env, "READER_BASE_URL", {
    example: "https://ai-gateway.vercel.sh/v1",
    contents: "scans",
  });
  if (!baseUrl) {
    throw new SettingsError(
      "READER_BASE_URL",
      "is missing. Use the address of the AI service, such as https://ai-gateway.vercel.sh/v1",
    );
  }
  return {
    kind: "openai-compatible",
    model,
    baseUrl,
    apiKey: readReaderKey(env, new URL(baseUrl)),
    mayTrain: readYesOrNo(env, "READER_MAY_TRAIN"),
  };
}

function readReaderKey(env: Env, url: URL): string | { from: "vercel" } | null {
  const apiKey = env.READER_API_KEY?.trim();
  if (apiKey) return apiKey;
  // The project's identity opens more than AI models, so no other service may
  // ever be shown it.
  if (env.VERCEL && url.origin === "https://ai-gateway.vercel.sh") {
    return { from: "vercel" };
  }
  if (hasNearbyHost(url)) return null;
  throw missingReaderKey();
}

function missingReaderKey(): SettingsError {
  return new SettingsError(
    "READER_API_KEY",
    "is missing. Create a key at the AI service.",
  );
}
