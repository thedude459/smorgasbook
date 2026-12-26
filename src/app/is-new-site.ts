import { unstable_cache } from "next/cache";
import { readSettings, type DatabaseSettings } from "../config/settings";
import { openSite } from "../config/site";

class NotSetUpYet extends Error {}

/**
 * Whether the host still has to create the first account.
 *
 * Remembers for good once they have, because asking the database each time
 * would let every visitor and bot wake it.
 */
export async function isNewSite(): Promise<boolean> {
  const { setupCode, database } = readSettings(process.env);
  if (setupCode === null) return false;
  const findWhetherSetUp = unstable_cache(async () => {
    const { accounts } = await openSite();
    // Thrown, because only what is returned is remembered.
    if (await accounts.needsSetUp()) throw new NotSetUpYet();
    return true;
  }, ["is-set-up", nameOf(database)]);
  try {
    await findWhetherSetUp();
    return false;
  } catch (error) {
    // If the database cannot be reached, signing in will explain.
    return error instanceof NotSetUpYet;
  }
}

/** Tells databases apart, without the password in the address. */
function nameOf(database: DatabaseSettings): string {
  if (database.kind === "sqlite") return database.path;
  const { host, pathname } = new URL(database.url);
  return host + pathname;
}
