import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe } from "vitest";
import { MemoryDataStore } from "../../src/adapters/data/memory/memory-data-store";
import { openPostgres } from "../../src/adapters/data/postgres/open-postgres";
import { openSqlite } from "../../src/adapters/data/sqlite/open-sqlite";
import { describeDataStore } from "./data-store.contract";
import { createTestDatabase, testPostgresUrl } from "./test-postgres";

const cleanUps: (() => Promise<void>)[] = [];

afterAll(async () => {
  for (const cleanUp of cleanUps) await cleanUp();
});

describeDataStore("Memory", async () => new MemoryDataStore());

describeDataStore("SQLite", async () => {
  const folder = await mkdtemp(join(tmpdir(), "smorgasbook-"));
  cleanUps.push(() => rm(folder, { recursive: true }));
  return openSqlite(join(folder, "cookbook.db"));
});

describe.skipIf(!testPostgresUrl)("with TEST_POSTGRES_URL", () => {
  describeDataStore("Postgres", async () => {
    const { url, drop } = await createTestDatabase();
    cleanUps.push(drop);
    return openPostgres(url);
  });
});
