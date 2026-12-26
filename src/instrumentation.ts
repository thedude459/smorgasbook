import { readSettings } from "./config/settings";

/** Runs once when the app starts, so the log names a wrong setting (HOST-6). */
export function register(): void {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  try {
    readSettings(process.env);
  } catch (error) {
    // The pages show it as well, so keep running.
    console.error(error instanceof Error ? error.message : error);
  }
}
