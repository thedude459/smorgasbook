/**
 * Where the files of scans are kept.
 *
 * It holds bytes under a name and knows nothing else: what kind of file it is,
 * and who may see it, is decided by the recipe it belongs to. Nothing in a
 * store may be reachable from outside the app.
 */
export interface ScanStore {
  /**
   * Keeps a file. Saving the same `id` again replaces it.
   *
   * @param id - from `randomUUID()`, never a name that someone typed
   */
  save(id: string, file: Uint8Array): Promise<void>;

  /** @returns the file, or `null` if there is none */
  read(id: string): Promise<Uint8Array | null>;

  /** Deletes files for good. Leaves out those that are already gone. */
  delete(ids: readonly string[]): Promise<void>;

  /** @returns the ids of all files, in any order. Leaves out other files. */
  list(): Promise<string[]>;
}
