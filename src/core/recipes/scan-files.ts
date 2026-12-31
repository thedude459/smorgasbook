import { createHash, randomUUID } from "node:crypto";
import type { Person } from "../accounts/person";
import { AppError } from "../errors";
import type { DataStore } from "../ports/data-store";
import type { ScanStore } from "../ports/scan-store";
import type { ScanType } from "./scan";

const DAY_MS = 24 * 60 * 60_000;

/** The most scans one person can add in a day (BOOK-17). */
const MAX_PER_DAY = 1_000;

/** A scan that someone may see. */
export interface OpenScan {
  type: ScanType;
  /** Fetches the file, which can wait until it is needed. */
  read: () => Promise<Uint8Array>;
}

/** Keeps the files of scans. It does not ask who may do this. */
export class ScanFiles {
  constructor(
    private readonly store: DataStore,
    private readonly files: ScanStore,
  ) {}

  /** @throws AppError of the kind `limit-reached` after too many in a day */
  async countUpload({ id }: Person, now: Date): Promise<void> {
    const tomorrow = new Date(now.getTime() + DAY_MS);
    const count = await this.store.countUp(`scans:${id}`, now, tomorrow);
    if (count > MAX_PER_DAY) {
      throw new AppError(
        "limit-reached",
        `You can add ${MAX_PER_DAY.toLocaleString("en")} scans a day. Please go on tomorrow.`,
      );
    }
  }

  /**
   * Keeps a file that nothing has yet. It is written down first, so that
   * `clean` finds it if anything fails after this.
   *
   * @returns its id
   */
  async keep(type: ScanType, file: Uint8Array, addedAt: Date): Promise<string> {
    const id = randomUUID();
    await this.store.addScan({ id, type, addedAt, hash: hashOf(file) });
    await this.files.save(id, file);
    return id;
  }

  /** @param type - `undefined` if there is no such scan to see */
  open(scanId: string, type: ScanType | undefined): OpenScan {
    if (!type) throw noSuchScan();
    return { type, read: () => this.read(scanId) };
  }

  /** @throws AppError of the kind `not-found` if the file is gone */
  async read(scanId: string): Promise<Uint8Array> {
    const file = await this.files.read(scanId);
    if (!file) throw noSuchScan();
    return file;
  }

  /** Deletes files for good. */
  delete(ids: readonly string[]): Promise<void> {
    return this.files.delete(ids);
  }
}

/** Tells one file from another. */
export function hashOf(file: Uint8Array): string {
  return createHash("sha256").update(file).digest("hex");
}

/** Says that a scan is not there, or not theirs to see. */
export function noSuchScan(): AppError {
  return new AppError(
    "not-found",
    "This scan is not here. It may have been removed.",
  );
}
