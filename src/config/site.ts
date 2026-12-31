import { Accounts } from "../core/accounts/accounts";
import { Families } from "../core/families/families";
import { Imports } from "../core/recipes/imports";
import { Scans } from "../core/recipes/scans";
import { Cookbooks } from "../core/recipes/cookbooks";
import { Sharing } from "../core/sharing/sharing";
import { openDataStore } from "./open-data-store";
import { openReader } from "./open-reader";
import { openScanStore } from "./open-scan-store";
import { readSettings, type Settings } from "./settings";

/** Everything pages need, built from the host's settings. */
export interface Site {
  settings: Settings;
  accounts: Accounts;
  families: Families;
  cookbooks: Cookbooks;
  sharing: Sharing;
  /** `null` if the host chose no place for them (HOST-3). */
  scans: Scans | null;
  /** `null` in the same case. */
  imports: Imports | null;
}

// Kept on `globalThis` because, in development, Next.js loads this file again
// after every change, and each copy would open its own connections.
const kept = globalThis as { smorgasbook?: Promise<Site> | undefined };

/**
 * Opens the site the first time it is needed, and then shares it.
 *
 * @throws SettingsError if the host has to fix a setting
 * @throws AppError if the database cannot be reached. The next call tries again.
 */
export function openSite(): Promise<Site> {
  kept.smorgasbook ??= build().catch((error: unknown) => {
    kept.smorgasbook = undefined;
    throw error;
  });
  return kept.smorgasbook;
}

async function build(): Promise<Site> {
  const settings = readSettings(process.env);
  const files = settings.scans && (await openScanStore(settings.scans));
  const reader = settings.reader && (await openReader(settings.reader));
  const store = await openDataStore(settings.database);
  const { setupCode, importsPerDay: perDay, readingLimitMs } = settings;
  const rules = { reader, perDay, timeLimitMs: readingLimitMs };
  return {
    settings,
    accounts: new Accounts(store, { setupCode }),
    families: new Families(store),
    cookbooks: new Cookbooks(store),
    sharing: new Sharing(store),
    scans: files && new Scans(store, files),
    imports: files && new Imports(store, files, rules),
  };
}
