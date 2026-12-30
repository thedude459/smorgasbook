/** The kinds of problem the app expects, and knows how to explain. */
export type AppErrorKind =
  | "invalid-input"
  | "not-signed-in"
  | "not-found"
  | "not-allowed"
  | "changed-by-someone-else"
  | "limit-reached"
  | "service-unavailable";

/**
 * A problem the app expects. Anything else that is thrown is a bug.
 *
 * The message is shown to people, so it says what happened and what to do
 * next, without technical details. Those go in `cause`, for the log.
 */
export class AppError extends Error {
  override readonly name = "AppError";

  readonly kind: AppErrorKind;

  /** What is wrong with each field of a form, by the field's name. */
  readonly fields: Record<string, string> | undefined;

  constructor(
    kind: AppErrorKind,
    message: string,
    options?: ErrorOptions & { fields?: Record<string, string> },
  ) {
    super(message, options);
    this.kind = kind;
    this.fields = options?.fields;
  }
}

/**
 * Tells whether a caught error is an {@link AppError}.
 *
 * Use this and not `instanceof`: Next.js can give a page and a route their
 * own copies of this file, and `instanceof` does not know the other copy.
 */
export function isAppError(error: unknown): error is AppError {
  return error instanceof Error && error.name === "AppError";
}
