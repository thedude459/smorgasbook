import type { z } from "zod";
import { AppError } from "./errors";

/**
 * Checks what someone filled in.
 *
 * @throws AppError of the kind `invalid-input`, explaining the first problem
 */
export function parse<T>(schema: z.ZodType<T, unknown>, value: unknown): T {
  const result = schema.safeParse(value);
  if (result.success) return result.data;
  throw new AppError(
    "invalid-input",
    result.error.issues[0]?.message ?? "Please check what you filled in.",
  );
}
