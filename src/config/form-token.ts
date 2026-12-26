import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

/**
 * Tokens that prove a form came from one of our own pages.
 *
 * The browser keeps a random key in a cookie that other sites and scripts
 * cannot read. Each form carries a token made with it, which another site
 * could not make. Next.js also refuses forms from other sites. This is a second
 * lock that does not depend on the first.
 */

/** Makes the key for one browser. */
export function newFormKey(): string {
  return randomBytes(32).toString("base64url");
}

/** Makes a token for one page. It is different every time. */
export function makeFormToken(key: string): string {
  const salt = randomBytes(16).toString("base64url");
  return `${salt}.${sign(key, salt)}`;
}

/** @returns whether the token was made with this browser's key */
export function isFormToken(key: string | undefined, token: string): boolean {
  const [salt, signature, ...rest] = token.split(".");
  if (!key || !salt || !signature || rest.length > 0) return false;
  const expected = Buffer.from(sign(key, salt));
  const given = Buffer.from(signature);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

function sign(key: string, salt: string): string {
  return createHmac("sha256", key).update(salt).digest("base64url");
}
