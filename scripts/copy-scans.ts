/**
 * Copies all scans and photos of a site to a folder on this computer, or back
 * (HOST-9). It finds the site's storage with the app's own settings. See
 * website/src/content/docs/host/scans.md.
 *
 * Node.js runs this file as it is, without a build. That is why the files it
 * uses import each other with ".ts", and use only types that can be left out.
 */
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { openFolder } from "../src/adapters/scans/folder/open-folder.ts";
import { openScanStore } from "../src/config/open-scan-store.ts";
import {
  readScanSettings,
  SettingsError,
  type ScanSettings,
} from "../src/config/settings.ts";
import { copyScans } from "../src/core/recipes/copy-scans.ts";

const USAGE = `Copies all scans and photos of a site.

  npm run copy-scans -- out <folder>   from the site's storage to the folder
  npm run copy-scans -- in <folder>    from the folder to the site's storage

Nothing is ever replaced or deleted. Put the site's settings for scans, such as
SCAN_STORE, in a file named .env.scans.`;

function nameOf(scans: ScanSettings): string {
  switch (scans.kind) {
    case "folder":
      return `the folder ${resolve(scans.path)}`;
    case "s3":
      return `the bucket ${scans.bucket}`;
    case "vercel-blob":
      return "Vercel Blob";
  }
}

function report(done: number, total: number): void {
  if (done % 25 === 0 || done === total) console.log(`${done} of ${total}`);
}

async function run([direction, path, ...rest]: string[]): Promise<void> {
  const isOut = direction === "out";
  if ((!isOut && direction !== "in") || !path || rest.length > 0) {
    throw new Error(USAGE);
  }
  const settings = readScanSettings(process.env);
  if (!settings) {
    throw new SettingsError(
      "SCAN_STORE",
      "is missing. Put the site's settings for scans in a file named .env.scans",
    );
  }
  const site = await openScanStore(settings);
  const folder = resolve(path);
  if (isOut) mkdirSync(folder, { recursive: true, mode: 0o700 });
  const copy = openFolder(folder);
  const [from, to] = isOut ? [site, copy] : [copy, site];
  const names = [nameOf(settings), folder];
  if (!isOut) names.reverse();
  console.log(`Copying from ${names[0]} to ${names[1]}`);
  const { copied, alreadyThere } = await copyScans(from, to, report);
  if (copied + alreadyThere === 0) {
    throw new Error(`There are no scans in ${names[0]}.`);
  }
  console.log(`Copied ${copied}. ${alreadyThere} were there already.`);
}

try {
  await run(process.argv.slice(2));
} catch (error) {
  const { message, cause } = error as Error;
  console.error(cause instanceof Error ? `${message}\n${cause}` : message);
  process.exitCode = 1;
}
