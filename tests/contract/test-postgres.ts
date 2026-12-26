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
  await runOnServer(`create database ${name}`);
  const url = new URL(testPostgresUrl!);
  url.pathname = `/${name}`;
  return {
    url: url.href,
    drop: () => runOnServer(`drop database ${name} with (force)`),
  };
}

async function runOnServer(statement: string): Promise<void> {
  const client = new Client({ connectionString: testPostgresUrl });
  await client.connect();
  try {
    await client.query(statement);
  } finally {
    await client.end();
  }
}
