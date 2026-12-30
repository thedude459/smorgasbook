import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import SqliteFile from "better-sqlite3";
import { Client } from "pg";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createTestDatabase,
  testPostgresUrl,
} from "../../tests/contract/test-postgres";
import type { NewAccount } from "../core/ports/data-store";
import { openDataStore } from "./open-data-store";
import type { DatabaseSettings } from "./settings";

const host: NewAccount = {
  person: {
    id: "host",
    name: "Test Host",
    email: "host@example.com",
    isHost: true,
    createdAt: new Date("2026-03-01T12:00:00.000Z"),
  },
  passwordHash: "hash",
  cookbookId: "cookbook",
  cookbookName: "Test cookbook",
};

/** Opens from several places at once, then again after closing. */
async function expectToKeepData(settings: DatabaseSettings): Promise<void> {
  const stores = await Promise.all(
    [1, 2, 3].map(() => openDataStore(settings)),
  );
  await stores[0]!.createHost(host);
  await Promise.all(stores.map((store) => store.close()));

  const reopened = await openDataStore(settings);
  expect(await reopened.findPerson("host")).toEqual(host.person);
  await reopened.close();
}

/** Puts the tables back as they were in the very first version. */
const toFirstVersion = `
  drop index recipes_photo_id;
  drop index recipes_photo_small_id;
  alter table recipes drop column photo_id;
  alter table recipes drop column photo_small_id;
  drop table share_links;
  drop table recipe_scans;
  drop table scans;
  drop table discarded_scans;
  alter table sessions drop column ends_at;
  delete from kysely_migration where name > '0002'`;

/** Upgrades a database in which someone was signed in. */
async function expectToKeepSession(
  settings: DatabaseSettings,
  downgrade: () => void | Promise<unknown>,
): Promise<void> {
  const session = {
    tokenHash: "hash",
    personId: "host",
    expiresAt: new Date("2026-05-30T12:00:00.000Z"),
  };
  const before = await openDataStore(settings);
  await before.createHost(host);
  await before.addSession({ ...session, endsAt: new Date(0) });
  await before.close();
  await downgrade();

  const upgraded = await openDataStore(settings);
  expect(await upgraded.findSession("hash", host.person.createdAt)).toEqual({
    person: host.person,
    session: { ...session, endsAt: session.expiresAt },
  });
  await upgraded.close();
}

describe("a SQLite file", () => {
  let folder: string;

  beforeEach(async () => {
    folder = await mkdtemp(join(tmpdir(), "smorgasbook-"));
  });

  afterEach(() => rm(folder, { recursive: true }));

  it("keeps its data when opened again (HOST-2)", async () => {
    await expectToKeepData({ kind: "sqlite", path: join(folder, "a.db") });
  });

  it("keeps people signed in after an upgrade", async () => {
    const path = join(folder, "a.db");
    await expectToKeepSession({ kind: "sqlite", path }, () => {
      const file = new SqliteFile(path);
      file.exec(toFirstVersion);
      file.close();
    });
  });

  it("names the setting when the folder is missing (HOST-6)", async () => {
    const path = join(folder, "missing", "a.db");
    await expect(openDataStore({ kind: "sqlite", path })).rejects.toThrow(
      /^DATABASE_URL: the folder .*missing does not exist/,
    );
  });

  it("says the service is unavailable when another program locks it", async () => {
    const path = join(folder, "a.db");
    const store = await openDataStore({ kind: "sqlite", path });
    const other = new SqliteFile(path);
    other.exec("begin immediate");
    await expect(store.createHost(host)).rejects.toMatchObject({
      name: "AppError",
      kind: "service-unavailable",
    });
    other.exec("rollback");
    other.close();
    expect(await store.createHost(host)).toBe(true);
    await store.close();
  }, 15_000);

  it("undoes an upgrade that fails halfway", async () => {
    const path = join(folder, "a.db");
    const file = new SqliteFile(path);
    // The upgrade creates this table last, and cannot while it exists.
    file.exec("create table counters (x)");
    await expect(openDataStore({ kind: "sqlite", path })).rejects.toThrow(
      /counters/,
    );
    const tables = file.prepare("select name from sqlite_master").all();
    expect(tables).toEqual([{ name: "counters" }]);
    file.close();
  });

  it("refuses a database upgraded by a newer version, changing nothing", async () => {
    const path = join(folder, "a.db");
    await (await openDataStore({ kind: "sqlite", path })).close();
    const file = new SqliteFile(path);
    file.exec("insert into kysely_migration values ('9999_future', 'x')");
    file.close();
    await expect(openDataStore({ kind: "sqlite", path })).rejects.toThrow(
      /9999_future/,
    );
  });
});

describe.skipIf(!testPostgresUrl)("a Postgres database", () => {
  it("keeps people signed in after an upgrade", async () => {
    const { url, drop } = await createTestDatabase();
    await expectToKeepSession({ kind: "postgres", url }, async () => {
      const client = new Client({ connectionString: url });
      await client.connect();
      await client.query(toFirstVersion);
      await client.end();
    });
    await drop();
  });

  it("keeps its data when opened again (HOST-2)", async () => {
    const { url, drop } = await createTestDatabase();
    await expectToKeepData({ kind: "postgres", url });
    await drop();
  });

  it("undoes an upgrade that fails halfway", async () => {
    const { url, drop } = await createTestDatabase();
    const client = new Client({ connectionString: url });
    await client.connect();
    await client.query("create table counters (x text)");
    await expect(openDataStore({ kind: "postgres", url })).rejects.toThrow(
      /counters/,
    );
    const { rows } = await client.query("select to_regclass('people') as t");
    expect(rows).toEqual([{ t: null }]);
    await client.end();
    await drop();
  });

  it("survives losing its connections", async () => {
    const { url, drop } = await createTestDatabase();
    const store = await openDataStore({ kind: "postgres", url });
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    const admin = new Client({ connectionString: url });
    await admin.connect();
    await admin.query(
      `select pg_terminate_backend(pid) from pg_stat_activity
       where datname = current_database() and pid <> pg_backend_pid()`,
    );
    await vi.waitFor(() => expect(logged).toHaveBeenCalled());
    logged.mockRestore();
    expect(await store.listPeople()).toEqual([]);
    await admin.end();
    await store.close();
    await drop();
  });
});

it("says the service is unavailable when Postgres cannot be reached", async () => {
  const url = "postgres://nobody@127.0.0.1:1/none";
  await expect(openDataStore({ kind: "postgres", url })).rejects.toMatchObject({
    name: "AppError",
    kind: "service-unavailable",
  });
});
