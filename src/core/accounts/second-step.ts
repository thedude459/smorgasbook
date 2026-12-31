import { AppError } from "../errors";
import type { DataStore } from "../ports/data-store";
import { countAttempt, forgetAttempts } from "./attempts";
import { findCodeStep } from "./authenticator";
import { hashSecret, isSameSecret } from "./secrets";

/**
 * Checks what someone typed as their second step, and uses it up (ACC-10): a
 * code from their app, a backup code, or the setup code. The last is the way
 * back in for a host who lost the others, because only they can set it.
 *
 * @throws AppError if it is wrong, was used before, or there were too many
 */
export async function spendCode(
  store: DataStore,
  { personId, code }: { personId: string; code: string },
  { setupCode, now }: { setupCode: string | null; now: Date },
): Promise<void> {
  await countAttempt(store, "code", personId, now);
  const typed = code.trim().slice(0, 200);
  const isRight =
    (setupCode !== null && isSameSecret(typed, setupCode)) ||
    (await spendAppCode(store, personId, { typed, now })) ||
    (await store.useBackupCode(personId, hashBackupCode(typed)));
  if (!isRight) {
    throw new AppError(
      "invalid-input",
      "That code is not right, or was used already. Wait for the next one and try again.",
    );
  }
  await forgetAttempts(store, "code", personId);
}

/** The form of a backup code that is stored. Capitals and spaces are fine. */
export function hashBackupCode(code: string): string {
  return hashSecret(code.toLowerCase().replace(/[^a-z2-7]/g, ""));
}

async function spendAppCode(
  store: DataStore,
  personId: string,
  { typed, now }: { typed: string; now: Date },
): Promise<boolean> {
  const secondStep = await store.findSecondStep(personId);
  if (!secondStep) return false;
  const step = findCodeStep(secondStep.key, typed.replace(/\s/g, ""), now);
  // Used up, so that nobody who saw it being typed can use it again.
  return step !== null && (await store.useCodeStep(personId, step));
}
