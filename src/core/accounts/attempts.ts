import { AppError } from "../errors";
import type { DataStore } from "../ports/data-store";

const WINDOW_MINUTES = 15;

/** What is being limited, and how many tries it gets in 15 minutes. */
const LIMITS = {
  /** Stops many guesses at one person's password. */
  email: 10,
  /** Stops one visitor guessing at many people's. A whole home may share it. */
  address: 50,
  /** The setup code is needed once, so all visitors share one limit. */
  setup: 10,
};

/**
 * Counts a try, before finding out whether it succeeds, so that many sent at
 * the same moment cannot slip past.
 *
 * @throws AppError of the kind `limit-reached` once there were too many
 */
export async function countAttempt(
  store: DataStore,
  kind: keyof typeof LIMITS,
  who: string,
  now: Date,
): Promise<void> {
  const expiresAt = new Date(now.getTime() + WINDOW_MINUTES * 60_000);
  const count = await store.countUp(`${kind}:${who}`, now, expiresAt);
  if (count > LIMITS[kind]) {
    throw new AppError(
      "limit-reached",
      `There were too many tries. Please wait ${WINDOW_MINUTES} minutes and try again.`,
    );
  }
}

/** Starts one count again from zero, once someone proves who they are. */
export async function forgetAttempts(
  store: DataStore,
  kind: keyof typeof LIMITS,
  who: string,
): Promise<void> {
  await store.resetCount(`${kind}:${who}`);
}
