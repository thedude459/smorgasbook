import { AppError } from "../errors";
import type { DataStore } from "../ports/data-store";

/** What is being limited, how many tries it gets, and in how long. */
const LIMITS = {
  /** Stops many guesses at one person's password. */
  email: { tries: 10, minutes: 15 },
  /** Stops one visitor guessing at many people's. A whole home may share it. */
  address: { tries: 50, minutes: 15 },
  /** The setup code is needed once, so all visitors share one limit. */
  setup: { tries: 10, minutes: 15 },
  /**
   * Six digits are few, so a day has to pass. Only someone who knows the
   * password gets this far, so a stranger cannot use it to lock a person out.
   */
  code: { tries: 10, minutes: 24 * 60 },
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
  const { tries, minutes } = LIMITS[kind];
  const expiresAt = new Date(now.getTime() + minutes * 60_000);
  const count = await store.countUp(`${kind}:${who}`, now, expiresAt);
  if (count > tries) {
    throw new AppError(
      "limit-reached",
      `There were too many tries. Please wait ${minutes < 60 ? `${minutes} minutes` : "a day"} and try again.`,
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
