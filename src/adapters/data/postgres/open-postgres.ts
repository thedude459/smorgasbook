import { attachDatabasePool } from "@vercel/functions";
import { Kysely, PostgresAdapter, PostgresDialect, sql } from "kysely";
import { Pool } from "pg";
import type { DataStore } from "../../../core/ports/data-store";
import { migrate } from "../sql/migrations";
import type { Database } from "../sql/schema";
import { SqlDataStore } from "../sql/sql-data-store";
import { asAppError, errorCode, translateErrors } from "../translate-errors";

/** Any number will do, as long as nothing else in the database uses it. */
const MIGRATION_LOCK = 7_604_381_279;

/**
 * Leaves locking to `migrateAlone`. Kysely's lock belongs to a connection, but
 * hosts such as Neon share each connection between many copies of the app, so
 * it could be left behind and block every later upgrade.
 */
class UnlockedPostgresDialect extends PostgresDialect {
  override createAdapter() {
    return new (class extends PostgresAdapter {
      override async acquireMigrationLock() {}
      override async releaseMigrationLock() {}
    })();
  }
}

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
    idleTimeoutMillis: 5_000,
    connectionTimeoutMillis: 10_000,
    query_timeout: 15_000,
  });
  // Vercel pauses the app between visits. This closes idle connections first,
  // so that they are not left open. Elsewhere it does nothing.
  attachDatabasePool(pool);
  // Without a listener, losing an idle connection would stop the whole app.
  // The pool replaces the connection when it is next needed.
  pool.on("error", (error) => {
    console.error("Lost an idle Postgres connection:", errorCode(error));
  });

  const db = new Kysely<Database>({
    dialect: new UnlockedPostgresDialect({ pool }),
  });
  try {
    await migrateAlone(db);
  } catch (error) {
    await db.destroy();
    throw asAppError(error, isUnavailable);
  }
  return translateErrors(new SqlDataStore(db), isUnavailable);
}

/** Upgrades the tables under a lock that ends with the transaction. */
async function migrateAlone(db: Kysely<Database>): Promise<void> {
  await db.transaction().execute(async (tx) => {
    await sql`select pg_advisory_xact_lock(${sql.lit(MIGRATION_LOCK)})`.execute(
      tx,
    );
    await migrate(tx);
  });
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
