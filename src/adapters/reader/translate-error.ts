import { AppError, isAppError, type AppErrorKind } from "../../core/errors.ts";

const messages: Record<number, [AppErrorKind, string]> = {
  401: [
    "service-unavailable",
    "The AI service does not accept this site's key. Please tell your host.",
  ],
  400: [
    "service-unavailable",
    "The AI service cannot read pictures with this site's settings. Please tell your host.",
  ],
  402: [
    "service-unavailable",
    "This site has no credit left with the AI service. Please tell your host.",
  ],
  429: [
    "limit-reached",
    "The AI service is busy, or this site has used it up for now. Please try again later.",
  ],
};
const sameAs: Record<number, number> = {
  403: 401,
  404: 400,
  413: 400,
  422: 400,
};

/**
 * Turns an error from an AI service's library into one of the app's own.
 *
 * Only its number and code are kept, and written to the log for the host. The
 * rest can hold the key's last letters or words from a family's recipe.
 */
export function translateError(error: unknown, signal: AbortSignal): AppError {
  if (isAppError(error)) return error;
  if (signal.aborted) {
    return new AppError(
      "service-unavailable",
      "Reading took too long. Please try again with fewer pages.",
    );
  }
  const { status, code, type } = (error ?? {}) as Record<string, unknown>;
  const names = [status, code, type].filter((name) =>
    /^[\w.-]{1,60}$/.test(String(name ?? "")),
  );
  const cause = new Error(`The AI service: ${names.join(" ") || "no answer"}`);
  console.error("reader:", cause.message);
  const number = Number(status);
  const [kind, message] = messages[sameAs[number] ?? number] ?? [
    "service-unavailable",
    "The AI service cannot be reached right now. Please try again in a minute.",
  ];
  return new AppError(kind, message, { cause });
}

/** The model stopped because its answer became too long. */
export function answerTooLong(): AppError {
  return new AppError(
    "limit-reached",
    "There is too much on these pages to read at once. Please try again with fewer pages.",
  );
}

/** The model would not answer. */
export function answerRefused(): AppError {
  return new AppError(
    "service-unavailable",
    "The AI service would not read these pages. Please write the recipe yourself.",
  );
}
