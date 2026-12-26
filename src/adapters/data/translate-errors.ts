import { AppError } from "../../core/errors";
import type { DataStore } from "../../core/ports/data-store";

/**
 * Wraps a store so that a database that is down, busy or unreachable is
 * reported as one of the app's own errors. Other errors are bugs, and pass
 * through unchanged.
 *
 * @param isUnavailable - recognises such an error from this database
 */
export function translateErrors(
  store: DataStore,
  isUnavailable: (error: unknown) => boolean,
): DataStore {
  return new Proxy(store, {
    get(target, property) {
      const member: unknown = Reflect.get(target, property, target);
      if (typeof member !== "function") return member;
      return async (...args: unknown[]) => {
        try {
          return (await Reflect.apply(member, target, args)) as unknown;
        } catch (error) {
          throw asAppError(error, isUnavailable);
        }
      };
    },
  });
}

/** Turns an "unavailable" error into an `AppError`, and returns others as is. */
export function asAppError(
  error: unknown,
  isUnavailable: (error: unknown) => boolean,
): unknown {
  if (!isUnavailable(error)) return error;
  return new AppError(
    "service-unavailable",
    "The cookbook cannot be reached right now. Please try again in a minute.",
    { cause: error },
  );
}

/** The `code` that Node.js and database drivers put on their errors. */
export function errorCode(error: unknown): string {
  if (typeof error !== "object" || error === null || !("code" in error)) {
    return "";
  }
  return typeof error.code === "string" ? error.code : "";
}
