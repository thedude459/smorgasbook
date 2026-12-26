import { describe, expect, it } from "vitest";
import { readSettings, SettingsError } from "./settings";

function problemWith(env: Record<string, string>): string {
  try {
    readSettings(env);
  } catch (error) {
    if (error instanceof SettingsError) return error.message;
    throw error;
  }
  return "none";
}

describe("DATABASE_URL (HOST-2, HOST-6)", () => {
  it.each([
    "postgres://cook:secret@db.example.com/cookbook?sslmode=require",
    "postgresql://localhost/cookbook",
  ])("accepts the Postgres address %s", (url) => {
    const env = { DATABASE_URL: ` ${url}\n`, VERCEL: "1" };
    expect(readSettings(env).database).toEqual({ kind: "postgres", url });
  });

  it.each([
    ["file:/data/cookbook.db", "/data/cookbook.db"],
    ["file:///data/cookbook.db", "/data/cookbook.db"],
    ["file:./cookbook.db", "./cookbook.db"],
    ["file:cookbook.db", "cookbook.db"],
  ])("accepts the SQLite file %s", (url, path) => {
    expect(readSettings({ DATABASE_URL: url }).database).toEqual({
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
