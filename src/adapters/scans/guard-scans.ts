import { AppError, isAppError } from "../../core/errors.ts";
import type { ScanStore } from "../../core/ports/scan-store";

/** The only form of name that `randomUUID()` makes. */
const ID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

/**
 * Wraps a store so that no name can lead to another file, such as `../x`, and
 * so that any failure is reported as one of the app's own errors. The original
 * is its `cause`, for the log. A store may also say itself what is wrong.
 */
export function guardScans(store: ScanStore): ScanStore {
  return {
    save: (id, file) => guard([id], () => store.save(id, file)),
    read: (id) => guard([id], () => store.read(id)),
    delete: (ids) => guard(ids, () => store.delete(ids)),
    list: async () =>
      (await guard([], () => store.list())).filter((id) => ID.test(id)),
  };
}

async function guard<Result>(
  ids: readonly string[],
  action: () => Promise<Result>,
): Promise<Result> {
  if (!ids.every((id) => ID.test(id))) throw new Error("Not a scan's id.");
  try {
    return await action();
  } catch (error) {
    if (isAppError(error)) throw error;
    throw new AppError(
      "service-unavailable",
      "The scans cannot be reached right now. Please try again in a minute.",
      { cause: error },
    );
  }
}
