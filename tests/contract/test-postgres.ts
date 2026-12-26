import { randomBytes } from "node:crypto";
import { Client } from "pg";

/**
 * A Postgres server for tests, whose user may create databases. For example
 * `postgres://postgres:postgres@localhost:5432/postgres`.
 */
export const testPostgresUrl = process.env.TEST_POSTGRES_URL;

if (!testPostgresUrl && process.env.CI) {
  throw new Error("TEST_POSTGRES_URL must be set in CI.");
}

/** Creates an empty database. */
export async function createTestDatabase(): Promise<{
  url: string;
  drop: () => Promise<void>;
}> {
  const name = `test_${randomBytes(8).toString("hex")}`;
  await run(testPostgresUrl!, `create database ${name}`);
  const url = new URL(testPostgresUrl!);
  url.pathname = `/${name}`;
  return {
    url: url.href,
    drop: () => run(testPostgresUrl!, `drop database ${name} with (force)`),
  };
}

/**
 * Empties every table, which is far quicker than a new database: Postgres
 * writes all its files to disk before it drops one.
 */
export async function emptyTestDatabase(url: string): Promise<void> {
  await run(
    url,
    `do $$ begin execute (
       select 'truncate ' || string_agg(quote_ident(tablename), ', ')
       from pg_tables
       where schemaname = 'public' and tablename not like 'kysely%'
     ); end $$`,
  );
}

async function run(url: string, statement: string): Promise<void> {
  const client = new Client({ connectionString: url });
  await client.connect();
  try {
    await client.query(statement);
  } finally {
    await client.end();
  }
}
