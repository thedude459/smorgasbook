import type { ScanStore } from "../ports/scan-store";

/**
 * Copies every file that the other place does not have yet (HOST-9). Nothing
 * is replaced or deleted there, so it is safe to stop and run again.
 *
 * One at a time, because a slow home connection could not send several large
 * ones before the time for each runs out.
 *
 * @param report - told after each file how many are done, and of how many
 * @returns how many were copied, and how many were there before
 */
export async function copyScans(
  from: ScanStore,
  to: ScanStore,
  report: (done: number, total: number) => void = () => {},
): Promise<{ copied: number; alreadyThere: number }> {
  const present = new Set(await to.list());
  const all = await from.list();
  const missing = all.filter((id) => !present.has(id));
  let copied = 0;
  for (const [index, id] of missing.entries()) {
    const file = await from.read(id);
    // Someone may have removed it since the list was made.
    if (file) {
      await to.save(id, file);
      copied += 1;
    }
    report(index + 1, missing.length);
  }
  return { copied, alreadyThere: all.length - missing.length };
}
