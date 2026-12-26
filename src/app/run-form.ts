import { randomBytes } from "node:crypto";
import { redirect } from "next/navigation";
import { SettingsError } from "../config/settings";
import { AppError, isAppError } from "../core/errors";
import type { FormState } from "../ui/form-state";
import { isOurForm } from "./visitor";

/**
 * Runs what a form asks for, and turns problems into something to show.
 *
 * Refuses a form that does not come from one of our own pages.
 *
 * @param name - for the log, which never gets anything the person typed
 * @param work - may return where to go next
 */
export async function runForm(
  name: string,
  form: FormData,
  work: () => Promise<FormState & { goTo?: string }>,
): Promise<FormState> {
  let result: FormState & { goTo?: string };
  try {
    if (!(await isOurForm(field(form, "csrf_token")))) {
      throw new AppError(
        "invalid-input",
        "This page was open for too long. Please reload it and try again.",
      );
    }
    result = await work();
    console.info(`${name}: done`);
  } catch (error) {
    if (isAppError(error)) {
      console.info(`${name}: ${error.kind}`);
      return { error: error.message, fields: error.fields };
    }
    if (error instanceof SettingsError) return { error: error.message };
    const code = randomBytes(4).toString("hex");
    // Not the whole error, because databases add the values to it.
    const details = error instanceof Error ? error.stack : typeof error;
    console.error(`${name}: failed, code ${code}`, details);
    return {
      error: `Something went wrong. If it keeps happening, tell your host this code: ${code}`,
    };
  }
  if (result.goTo) redirect(result.goTo);
  return result;
}

/** Reads one field of a form. A missing one is the same as an empty one. */
export function field(form: FormData, name: string): string {
  const value = form.get(name);
  return typeof value === "string" ? value : "";
}
