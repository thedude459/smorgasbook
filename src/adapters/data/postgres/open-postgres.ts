import { Kysely, PostgresDialect } from "kysely";
import { Pool } from "pg";
import type { DataStore } from "../../../core/ports/data-store";
import { migrate } from "../sql/migrations";
import type { Database } from "../sql/schema";
import { SqlDataStore } from "../sql/sql-data-store";
import { asAppError, errorCode, translateErrors } from "../translate-errors";

/**
 * Connects to Postgres and brings its tables up to date.
 *
 * @param url - such as `postgres://user:password@host/database`
 */
export async function openPostgres(url: string): Promise<DataStore> {
  const pool = new Pool({
    connectionString: url,
    // Vercel runs many copies of the app, and small databases allow few
    // connections.
    max: 5,
    connectionTimeoutMillis: 10_000,
    query_timeout: 15_000,
  });
  // Without a listener, losing an idle connection would stop the whole app.
  // The pool replaces the connection when it is next needed.
  pool.on("error", (error) => {
    console.error("Lost an idle Postgres connection:", errorCode(error));
  });

  const db = new Kysely<Database>({ dialect: new PostgresDialect({ pool }) });
  try {
    await migrate(db, { inTransaction: false });
  } catch (error) {
    await db.destroy();
    throw asAppError(error, isUnavailable);
  }
  return translateErrors(new SqlDataStore(db), isUnavailable);
}

function isUnavailable(error: unknown): boolean {
  const code = errorCode(error);
  return (
    // Network errors from Node.js
    /^(ECONN|ENOTFOUND|EAI_AGAIN|ETIMEDOUT|EHOSTUNREACH|EPIPE)/.test(code) ||
    // Postgres: connection lost, too many connections, shutting down
    /^(08...|53...|57P..)$/.test(code) ||
    // The pg library gives these no code
    (error instanceof Error &&
      /timeout|connection terminated/i.test(error.message))
  );
}
