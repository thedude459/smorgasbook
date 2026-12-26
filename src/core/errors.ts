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

  constructor(
    readonly kind: AppErrorKind,
    message: string,
    options?: ErrorOptions,
  ) {
    super(message, options);
  }
}
