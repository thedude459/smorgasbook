import { execFileSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import SqliteFile from "better-sqlite3";
import { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import packageJson from "../../package.json";
import { openDataStore } from "../../src/config/open-data-store";
import type { DatabaseSettings } from "../../src/config/settings";
import { createTestDatabase, testPostgresUrl } from "../contract/test-postgres";
import { fillSite, readSite } from "./filled-site";

/*
 * Opens a filled database from every minor release with the current code. Each
 * has a folder here, with what was in it as that release read it.
 *
 * `SAVE_RELEASE=0.4 npx vitest run tests/upgrades` makes the folder for a
 * release (docs/releasing.md). It needs `TEST_POSTGRES_URL` and `pg_dump`.
 */
const toSave = process.env.SAVE_RELEASE;
const here = import.meta.dirname;
const releases = readdirSync(here, { withFileTypes: true })
  .filter((entry) => entry.isDirectory() && entry.name !== toSave)
  .map(({ name }) => name);

const read = (release: string, file: string) =>
  readFileSync(join(here, release, file), "utf8");

/** A database of one kind, for as long as a test takes. */
interface TestDatabase {
  settings: DatabaseSettings;
  /** Fills it from a file, while it is still empty. */
  load: (statements: string) => Promise<void>;
  /** Everything in it, as statements that `load` understands. */
  dump: () => string;
  /** What its tables, columns, indexes and rules are. */
  describe: () => Promise<unknown[]>;
  drop: () => Promise<void>;
}

async function createSqlite(): Promise<TestDatabase> {
  const folder = mkdtempSync(join(tmpdir(), "smorgasbook-"));
  const path = join(folder, "cookbook.db");
  const withFile = <T>(work: (file: SqliteFile.Database) => T): T => {
    const file = new SqliteFile(path);
    try {
      // Tables can come before the ones they refer to.
      file.pragma("foreign_keys = OFF");
      return work(file);
    } finally {
      file.close();
    }
  };
  return {
    settings: { kind: "sqlite", path },
    load: async (statements) => withFile((file) => void file.exec(statements)),
    dump: () => withFile(dumpSqlite),
    describe: async () =>
      withFile((file) =>
        file.prepare("select name, sql from sqlite_master order by name").all(),
      ),
    drop: async () => rmSync(folder, { recursive: true }),
  };
}

function dumpSqlite(file: SqliteFile.Database): string {
  // Tables first. Those without SQL belong to SQLite itself.
  const parts = file
    .prepare<[], { type: string; name: string; sql: string }>(
      `select type, name, sql from sqlite_master where sql is not null
       order by type = 'table' desc, name`,
    )
    .all();
  return parts
    .flatMap(({ type, name, sql }) => {
      if (type !== "table") return [sql];
      const columns = file.pragma(`table_info("${name}")`) as {
        name: string;
      }[];
      const values = columns.map((column) => `quote("${column.name}")`);
      const rows = file
        .prepare<[], string>(
          `select concat_ws(', ', ${values.join(", ")}) from "${name}"`,
        )
        .pluck()
        .all();
      return [
        sql,
        ...rows.map((row) => `insert into "${name}" values (${row})`),
      ];
    })
    .map((statement) => `${statement};\n`)
    .join("");
}

async function createPostgres(): Promise<TestDatabase> {
  const { url, drop } = await createTestDatabase();
  const query = async (statements: string) => {
    const client = new Client({ connectionString: url });
    await client.connect();
    try {
      return await client.query<Record<string, unknown>>(statements);
    } finally {
      await client.end();
    }
  };
  return {
    settings: { kind: "postgres", url },
    load: async (statements) => void (await query(statements)),
    dump: () =>
      execFileSync(
        "pg_dump",
        ["--inserts", "--no-owner", "--no-privileges", url],
        { encoding: "utf8" },
      )
        // Settings of newer servers, commands for psql, and comments
        .replace(/^(SET|\\|--).*\n/gm, "")
        .replace(/\n{2,}/g, "\n"),
    describe: async () => {
      const { rows } = await query(
        `select concat_ws(' ', table_name, column_name, data_type, is_nullable,
           column_default) as part
         from information_schema.columns where table_schema = 'public'
         union all select indexdef from pg_indexes where schemaname = 'public'
         union all select concat_ws(' ', conrelid::regclass, conname,
           pg_get_constraintdef(oid))
         from pg_constraint
         where connamespace = 'public'::regnamespace and contype <> 'n'
         order by part`,
      );
      return rows;
    },
    drop,
  };
}

/** Opens a database, which upgrades it, and closes it again. */
async function withStore<T>(
  { settings }: TestDatabase,
  work: (store: Awaited<ReturnType<typeof openDataStore>>) => Promise<T>,
): Promise<T> {
  const store = await openDataStore(settings);
  try {
    return await work(store);
  } finally {
    await store.close();
  }
}

it("has the last release here, to upgrade from (docs/releasing.md)", () => {
  const [major, minor] = packageJson.version.split(".");
  expect([...releases, toSave]).toContain(`${major}.${minor}`);
});

describe.each([
  { kind: "sqlite", create: createSqlite, skip: false },
  { kind: "postgres", create: createPostgres, skip: !testPostgresUrl },
])("upgrading $kind", ({ kind, create, skip }) => {
  describe.skipIf(skip).each(releases)("from %s", (release) => {
    let database: TestDatabase;

    beforeAll(async () => {
      database = await create();
      await database.load(read(release, `${kind}.sql`));
      await withStore(database, async () => {});
    });

    afterAll(() => database.drop());

    it("keeps everything that was in it", async () => {
      expect(await withStore(database, readSite)).toMatchObject(
        JSON.parse(read(release, "expected.json")) as object,
      );
    });

    it("leaves the same tables as a new site has", async () => {
      const fresh = await create();
      await withStore(fresh, async () => {});
      expect(await database.describe()).toEqual(await fresh.describe());
      await fresh.drop();
    });
  });
});

it.runIf(toSave)("saves this version for later", async () => {
  const folder = join(here, toSave!);
  mkdirSync(folder, { recursive: true });
  const seen = [];
  for (const [kind, create] of [
    ["sqlite", createSqlite],
    ["postgres", createPostgres],
  ] as const) {
    const database = await create();
    await withStore(database, fillSite);
    writeFileSync(join(folder, `${kind}.sql`), database.dump());
    seen.push(await withStore(database, readSite));
    await database.drop();
  }
  expect(seen[1]).toEqual(seen[0]);
  const expected = `${JSON.stringify(seen[0], null, 2)}\n`;
  writeFileSync(join(folder, "expected.json"), expected);
});
