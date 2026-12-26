import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

/** Makes a secret for a link or session that nobody can guess. */
export function newSecret(): string {
  return randomBytes(32).toString("base64url");
}

/**
 * The form of a secret that is stored, so that a leaked database opens nothing.
 * A fast hash is enough here because, unlike passwords, secrets are random.
 */
export function hashSecret(secret: string): string {
  return createHash("sha256").update(secret).digest("base64url");
}

/** Compares two secrets without the time taken revealing how close they are. */
export function isSameSecret(a: string, b: string): boolean {
  return timingSafeEqual(
    Buffer.from(hashSecret(a)),
    Buffer.from(hashSecret(b)),
  );
}
