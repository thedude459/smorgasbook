import { expect, test, vi } from "vitest";
import { AppError, isAppError } from "./errors";

test("an expected problem is recognised, also from another copy of the file", async () => {
  vi.resetModules();
  const copy = await import("./errors");
  const other = new copy.AppError("not-found", "Not here.");

  expect(other).not.toBeInstanceOf(AppError);
  expect(isAppError(other)).toBe(true);
  expect(isAppError(new AppError("not-found", "Not here."))).toBe(true);
  expect(isAppError(new Error("a bug"))).toBe(false);
  expect(isAppError(null)).toBe(false);
});
