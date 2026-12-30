import { accessSync, constants, existsSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import type { ScanStore } from "../core/ports/scan-store";
import { SettingsError, type ScanSettings } from "./settings.ts";

/**
 * Opens the place the host chose for scans. As with databases, only the
 * adapter that was chosen is loaded.
 *
 * @throws SettingsError if the folder cannot be used
 */
export async function openScanStore(scans: ScanSettings): Promise<ScanStore> {
  switch (scans.kind) {
    case "folder": {
      const folder = resolve(scans.path);
      prepareFolder(folder);
      const { openFolder } =
        await import("../adapters/scans/folder/open-folder.ts");
      return openFolder(folder);
    }
    case "s3": {
      const { openS3 } = await import("../adapters/scans/s3/open-s3.ts");
      return openS3(scans);
    }
    case "vercel-blob": {
      const { openVercelBlob } =
        await import("../adapters/scans/vercel-blob/open-vercel-blob.ts");
      return openVercelBlob(scans.access);
    }
  }
}

/** Creates the folder, but not the one it is in: see `openDataStore`. */
function prepareFolder(folder: string): void {
  if (!existsSync(dirname(folder))) {
    throw new SettingsError(
      "SCAN_FOLDER",
      `the folder ${dirname(folder)} does not exist. Create it, or attach the disk it is on.`,
    );
  }
  try {
    mkdirSync(folder, { recursive: true, mode: 0o700 });
    accessSync(folder, constants.R_OK | constants.W_OK | constants.X_OK);
  } catch (error) {
    throw new SettingsError(
      "SCAN_FOLDER",
      `the app may not write to ${folder}, or it is not a folder.`,
      { cause: error },
    );
  }
}
