import { describe, expect, it } from "vitest";
import { readSettings, SettingsError } from "./settings";

const valid = {
  DATABASE_URL: "file:cookbook.db",
  SITE_URL: "https://recipes.example.com",
};

function problemWith(env: Record<string, string>): string {
  try {
    readSettings({ ...valid, ...env });
  } catch (error) {
    if (error instanceof SettingsError) return error.message;
    throw error;
  }
  return "none";
}

describe("DATABASE_URL (HOST-2, HOST-6)", () => {
  it.each([
    "postgres://cook:secret@db.example.com/cookbook?sslmode=verify-full",
    "postgresql://localhost/cookbook",
  ])("accepts the Postgres address %s", (url) => {
    const env = { DATABASE_URL: ` ${url}\n`, VERCEL: "1" };
    expect(readSettings({ ...valid, ...env }).database).toEqual({
      kind: "postgres",
      url,
    });
  });

  it.each([
    "",
    "?sslmode=require",
    "?sslmode=prefer&uselibpqcompat=true",
    "?ssl=0",
  ])(
    "always checks and encrypts a connection over a network, given '%s'",
    (query) => {
      const DATABASE_URL = `postgres://cook@db.example.com/cookbook${query}`;
      expect(readSettings({ ...valid, DATABASE_URL }).database).toEqual({
        kind: "postgres",
        url: "postgres://cook@db.example.com/cookbook?sslmode=verify-full",
      });
    },
  );

  it.each(["disable", "no-verify"])(
    "refuses sslmode=%s over a network",
    (mode) => {
      const at = (host: string) => ({
        DATABASE_URL: `postgres://cook:hunter2@${host}/cookbook?sslmode=${mode}`,
      });
      for (const host of ["db.example.com", "192.168.1.5", "[2001:db8::1]"]) {
        expect(problemWith(at(host))).toMatch(/^DATABASE_URL: .*verify-full/);
        expect(problemWith(at(host))).not.toContain("hunter2");
      }
    },
  );

  it.each(["localhost", "127.0.0.1", "[::1]", "db"])(
    "does not need it on the same computer, as %s",
    (host) => {
      const url = `postgres://cook@${host}/cookbook`;
      expect(readSettings({ ...valid, DATABASE_URL: url }).database).toEqual({
        kind: "postgres",
        url,
      });
    },
  );

  it.each([
    ["file:/data/cookbook.db", "/data/cookbook.db"],
    ["file:///data/cookbook.db", "/data/cookbook.db"],
    ["file:./cookbook.db", "./cookbook.db"],
    ["file:cookbook.db", "cookbook.db"],
  ])("accepts the SQLite file %s", (url, path) => {
    expect(readSettings({ ...valid, DATABASE_URL: url }).database).toEqual({
      kind: "sqlite",
      path,
    });
  });

  it.each(["", "mysql://localhost/x", "/data/cookbook.db"])(
    "names the setting when it is '%s'",
    (value) => {
      expect(problemWith({ DATABASE_URL: value })).toMatch(/^DATABASE_URL: /);
    },
  );

  it.each(["file:", "file:/", "file:/data/", "file://data/cookbook.db"])(
    "asks for a file name when it is %s",
    (value) => {
      expect(problemWith({ DATABASE_URL: value })).toMatch(/must name a file/);
    },
  );

  it("refuses a SQLite file on Vercel, where it would be lost", () => {
    const env = { DATABASE_URL: "file:/data/cookbook.db", VERCEL: "1" };
    expect(problemWith(env)).toMatch(/cannot be a file on Vercel/);
  });

  it("does not repeat the password in the message", () => {
    const problem = problemWith({
      DATABASE_URL: "postgres://cook:hunter2@[bad/x",
    });
    expect(problem).toMatch(/not a valid address/);
    expect(problem).not.toContain("hunter2");
  });
});

describe("SITE_URL", () => {
  it.each([
    ["https://recipes.example.com/", "https://recipes.example.com"],
    ["http://localhost:3000", "http://localhost:3000"],
  ])("accepts %s", (value, siteUrl) => {
    expect(readSettings({ ...valid, SITE_URL: value }).siteUrl).toBe(siteUrl);
  });

  it("is worked out on Vercel", () => {
    const env = {
      DATABASE_URL: "postgres://localhost/cookbook",
      VERCEL: "1",
      VERCEL_PROJECT_PRODUCTION_URL: "cookbook.vercel.app",
      VERCEL_URL: "cookbook-abc123.vercel.app",
    };
    expect(readSettings({ ...env, VERCEL_ENV: "production" }).siteUrl).toBe(
      "https://cookbook.vercel.app",
    );
    expect(readSettings({ ...env, VERCEL_ENV: "preview" }).siteUrl).toBe(
      "https://cookbook-abc123.vercel.app",
    );
  });

  it.each([
    ["", /is missing/],
    ["recipes.example.com", /only an address/],
    ["https://example.com/recipes", /only an address/],
    ["ftp://example.com", /only an address/],
    ["http://recipes.example.com", /https/],
  ])("names the setting when it is '%s'", (value, problem) => {
    expect(problemWith({ SITE_URL: value })).toMatch(/^SITE_URL: /);
    expect(problemWith({ SITE_URL: value })).toMatch(problem);
  });
});

describe("SETUP_CODE (ACC-5)", () => {
  it("may be left out", () => {
    expect(readSettings(valid).setupCode).toBeNull();
  });

  it("accepts a long one", () => {
    const code = "kf83-ms02-qpz7-1xv5";
    expect(readSettings({ ...valid, SETUP_CODE: code }).setupCode).toBe(code);
  });

  it.each(["short", "aaaaaaaaaaaaaaaaaaaa"])("refuses %s", (value) => {
    const problem = problemWith({ SETUP_CODE: value });
    expect(problem).toMatch(/^SETUP_CODE: .*easy to guess/);
    expect(problem).not.toContain(value);
  });
});

describe("BEHIND_PROXY", () => {
  it("is always so on Vercel, and otherwise only if the host says so", () => {
    const vercel = { DATABASE_URL: "postgres://localhost/x", VERCEL: "1" };
    expect(readSettings({ ...valid, ...vercel }).behindProxy).toBe(true);
    expect(readSettings(valid).behindProxy).toBe(false);
    expect(readSettings({ ...valid, BEHIND_PROXY: "yes" }).behindProxy).toBe(
      true,
    );
    expect(problemWith({ BEHIND_PROXY: "true" })).toMatch(/yes or no/);
  });
});

describe("SCAN_STORE (HOST-3, HOST-6)", () => {
  const s3 = {
    SCAN_STORE: "s3",
    S3_BUCKET: "scans",
    S3_ENDPOINT: "https://s3.example.com",
    S3_ACCESS_KEY_ID: "name",
    S3_SECRET_ACCESS_KEY: "secret",
  };
  const keys = { accessKeyId: "name", secretAccessKey: "secret" };
  const onAws = { ...s3, S3_ENDPOINT: "", S3_REGION: "eu-west-1" };
  const token = "vercel_blob_rw_store_secret";
  const scansWith = (env: Record<string, string>) =>
    readSettings({ ...valid, ...env }).scans;

  it("does without scans unless the host chose a place for them", () => {
    expect(scansWith({})).toBeNull();
    expect(scansWith({ SCAN_STORE: " " })).toBeNull();
  });

  it("reads a folder", () => {
    expect(
      scansWith({ SCAN_STORE: "folder", SCAN_FOLDER: "/data/scans" }),
    ).toEqual({ kind: "folder", path: "/data/scans" });
  });

  it("reads S3 and services like it", () => {
    const common = { kind: "s3", bucket: "scans", keys };
    expect(scansWith(s3)).toEqual({
      ...common,
      region: "auto",
      endpoint: "https://s3.example.com/",
    });
    expect(scansWith({ ...s3, S3_ENDPOINT: "http://minio:9000" })).toEqual({
      ...common,
      region: "auto",
      endpoint: "http://minio:9000/",
    });
    expect(scansWith(onAws)).toEqual({
      ...common,
      region: "eu-west-1",
      endpoint: null,
    });
  });

  it("uses the computer's own role on AWS when there is no key", () => {
    expect(
      scansWith({ ...onAws, S3_ACCESS_KEY_ID: "", S3_SECRET_ACCESS_KEY: "" }),
    ).toMatchObject({ keys: null });
  });

  it("prefers the identity Vercel gives to a token that never expires", () => {
    const blob = {
      SCAN_STORE: "vercel-blob",
      BLOB_STORE_ID: "store_1",
      BLOB_READ_WRITE_TOKEN: token,
    };
    expect(scansWith(blob)).toEqual({ kind: "vercel-blob", access: { token } });
    const vercel = { VERCEL: "1", DATABASE_URL: "postgres://localhost/a" };
    expect(scansWith({ ...blob, ...vercel })).toEqual({
      kind: "vercel-blob",
      access: { storeId: "store_1" },
    });
  });

  it("uses the Blob store that the host chose, if there are two", () => {
    const vercel = {
      VERCEL: "1",
      DATABASE_URL: "postgres://localhost/a",
      SCAN_STORE: "vercel-blob",
      SCAN_BLOB_STORE_ID: " store_2 ",
    };
    const access = { storeId: "store_2" };
    const chosen = { kind: "vercel-blob", access };
    expect(scansWith(vercel)).toEqual(chosen);
    expect(scansWith({ ...vercel, BLOB_STORE_ID: "store_1" })).toEqual(chosen);
  });

  it.each([
    [{ SCAN_STORE: "disk" }, /^SCAN_STORE: must be vercel-blob, s3 or folder/],
    [{ SCAN_STORE: "folder" }, /^SCAN_FOLDER: is missing/],
    [
      {
        SCAN_STORE: "folder",
        VERCEL: "1",
        DATABASE_URL: "postgres://localhost/a",
      },
      /^SCAN_STORE: cannot be a folder on Vercel/,
    ],
    [{ ...s3, S3_BUCKET: "" }, /^S3_BUCKET: is missing/],
    [{ ...onAws, S3_REGION: "" }, /^S3_REGION: is missing/],
    [{ ...s3, S3_ENDPOINT: "s3.example.com" }, /^S3_ENDPOINT: must be only/],
    [
      { ...s3, S3_ENDPOINT: "https://name:secret@s3.example.com" },
      /^S3_ENDPOINT: must be only/,
    ],
    [
      { ...s3, S3_ENDPOINT: "http://s3.example.com" },
      /^S3_ENDPOINT: must start with https/,
    ],
    [{ ...s3, S3_ACCESS_KEY_ID: "" }, /^S3_ACCESS_KEY_ID: is missing/],
    [{ ...s3, S3_SECRET_ACCESS_KEY: "" }, /^S3_SECRET_ACCESS_KEY: is missing/],
    [
      { ...s3, S3_ACCESS_KEY_ID: "", S3_SECRET_ACCESS_KEY: "" },
      /^S3_ACCESS_KEY_ID: is missing/,
    ],
    [{ SCAN_STORE: "vercel-blob" }, /^BLOB_READ_WRITE_TOKEN: is missing/],
    [
      {
        SCAN_STORE: "vercel-blob",
        VERCEL: "1",
        DATABASE_URL: "postgres://localhost/a",
      },
      /^BLOB_STORE_ID: is missing.*SCAN_BLOB_STORE_ID/,
    ],
    // Such as the token by mistake
    [
      {
        SCAN_STORE: "vercel-blob",
        SCAN_BLOB_STORE_ID: "vercel_blob_rw_1_secret@",
      },
      /^SCAN_BLOB_STORE_ID: must be only the id/,
    ],
    // The identity that Vercel gives does not exist elsewhere.
    [
      { SCAN_STORE: "vercel-blob", BLOB_STORE_ID: "store_1" },
      /^BLOB_READ_WRITE_TOKEN: is missing/,
    ],
  ])("names the setting to fix, and repeats no secret: %j", (env, problem) => {
    const message = problemWith(env);
    expect(message).toMatch(problem);
    expect(message).not.toContain("secret@");
  });
});
