import { setTimeout as wait } from "node:timers/promises";
import SqliteFile from "better-sqlite3";
import { Kysely, SqliteDialect } from "kysely";
import type { DataStore } from "../../../core/ports/data-store";
import { migrate } from "../sql/migrations";
import type { Database } from "../sql/schema";
import { SqlDataStore } from "../sql/sql-data-store";
import { asAppError, errorCode, translateErrors } from "../translate-errors";

/** How long to wait for another program that is saving. */
const BUSY_TIMEOUT_MS = 5_000;

/**
 * Opens a SQLite file, creating it if needed, and brings its tables up to date.
 *
 * @param path - a file in a folder that already exists
 */
export async function openSqlite(path: string): Promise<DataStore> {
  const file = new SqliteFile(path, { timeout: BUSY_TIMEOUT_MS });
  // Lets people read while someone else is saving.
  file.pragma("journal_mode = WAL");
  // SQLite ignores references between tables unless asked.
  file.pragma("foreign_keys = ON");

  const db = new Kysely<Database>({
    dialect: new SqliteDialect({ database: file }),
  });
  try {
    await beginAlone(file);
    await migrate(db, { inTransaction: true });
    file.exec("commit");
  } catch (error) {
    // Closing the file undoes a transaction that was not finished.
    file.close();
    throw asAppError(error, isUnavailable);
  }
  return translateErrors(new SqlDataStore(db), isUnavailable);
}

/**
 * Begins a transaction that keeps every other writer out.
 *
 * SQLite's own waiting would stop this whole process, including another copy
 * of the store that is trying to finish, so this waits between attempts.
 */
async function beginAlone(file: SqliteFile.Database): Promise<void> {
  const giveUpAt = Date.now() + 2 * BUSY_TIMEOUT_MS;
  file.pragma("busy_timeout = 0");
  for (;;) {
    try {
      file.exec("begin immediate");
      break;
    } catch (error) {
      if (errorCode(error) !== "SQLITE_BUSY" || Date.now() > giveUpAt) {
        throw error;
      }
      await wait(50);
    }
  }
  file.pragma(`busy_timeout = ${BUSY_TIMEOUT_MS}`);
}

function isUnavailable(error: unknown): boolean {
  return /^SQLITE_(BUSY|LOCKED|IOERR|CANTOPEN|FULL)/.test(errorCode(error));
}
