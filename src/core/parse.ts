import type { z } from "zod";
import { AppError } from "./errors";

/**
 * Checks what someone filled in.
 *
 * @throws AppError of the kind `invalid-input`, explaining every
 * problem, and which field each one is in (BOOK-14)
 */
export function parse<T>(schema: z.ZodType<T, unknown>, value: unknown): T {
  const result = schema.safeParse(value);
  if (result.success) return result.data;
  const fields: Record<string, string> = {};
  for (const { path, message } of result.error.issues) {
    // The first problem of a field is the one to fix first.
    fields[String(path[0] ?? "")] ??= message;
  }
  throw new AppError("invalid-input", Object.values(fields).join(" "), {
    fields,
  });
}
