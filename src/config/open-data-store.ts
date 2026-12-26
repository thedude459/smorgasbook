import { existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import type { DataStore } from "../core/ports/data-store";
import { SettingsError, type DatabaseSettings } from "./settings";

/**
 * Opens the database the host chose, ready to use.
 *
 * Each adapter is loaded only when chosen, so a site on Postgres never loads
 * SQLite.
 *
 * @throws SettingsError if the folder for a SQLite file does not exist
 * @throws AppError if the database cannot be reached
 */
export async function openDataStore(
  database: DatabaseSettings,
): Promise<DataStore> {
  if (database.kind === "postgres") {
    const { openPostgres } =
      await import("../adapters/data/postgres/open-postgres");
    return openPostgres(database.url);
  }
  const folder = dirname(resolve(database.path));
  // Not created here: a missing folder usually means a disk is not attached,
  // and recipes saved beside it would be lost with the container.
  if (!existsSync(folder)) {
    throw new SettingsError(
      "DATABASE_URL",
      `the folder ${folder} does not exist. Create it, or attach the disk it is on.`,
    );
  }
  const { openSqlite } = await import("../adapters/data/sqlite/open-sqlite");
  return openSqlite(database.path);
}
