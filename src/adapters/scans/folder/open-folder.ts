import { randomUUID } from "node:crypto";
import { readdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { ScanStore } from "../../../core/ports/scan-store";
import { guardScans } from "../guard-scans.ts";

/**
 * Keeps scans as files that only the app's own user can open.
 *
 * @param folder - one that already exists
 */
export function openFolder(folder: string): ScanStore {
  return guardScans({
    async save(id, file) {
      // Written under another name first, so that nobody ever reads half a
      // file, and a full disk leaves the old one as it was.
      const unfinished = join(folder, `${randomUUID()}.unfinished`);
      try {
        await writeFile(unfinished, file, { mode: 0o600, flush: true });
        await rename(unfinished, join(folder, id));
      } catch (error) {
        await rm(unfinished, { force: true });
        throw error;
      }
    },

    async read(id) {
      try {
        return new Uint8Array(await readFile(join(folder, id)));
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
        throw error;
      }
    },

    async delete(ids) {
      for (const id of ids) await rm(join(folder, id), { force: true });
    },

    list: () => readdir(folder),
  });
}
