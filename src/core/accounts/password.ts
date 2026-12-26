import {
  randomBytes,
  scrypt,
  timingSafeEqual,
  type ScryptOptions,
} from "node:crypto";
import { z } from "zod";

/** The settings of scrypt: work, block size and repeats. */
export interface PasswordCost {
  N: number;
  r: number;
  p: number;
}

/**
 * How much work one guess costs. Follows the OWASP password storage advice:
 * about 64 MB of memory, twice over. The numbers are stored with each hash, so
 * they can be raised later without locking anyone out.
 */
const COST: PasswordCost = { N: 2 ** 16, r: 8, p: 2 };
const KEY_LENGTH = 32;

/**
 * Checks a new password. Long beats complicated, so length is the only rule,
 * apart from refusing the same few characters over and over.
 */
export const newPasswordSchema = z
  .string()
  .min(12, "Please use a password of at least 12 characters.")
  .max(200, "Please use a password of at most 200 characters.")
  .refine((password) => new Set(password).size >= 5, {
    message: "That password is too easy to guess. Try three or four words.",
  });

/**
 * Turns a password into text that is safe to store.
 *
 * @param cost - lower it only in tests, which would otherwise be slow
 */
export async function hashPassword(
  password: string,
  cost: PasswordCost = COST,
): Promise<string> {
  const salt = randomBytes(16);
  const { N, r, p } = cost;
  const key = await deriveKey(password, salt, cost);
  return ["scrypt", N, r, p, encode(salt), encode(key)].join("$");
}

/**
 * Checks a password against a stored hash.
 *
 * @param stored - `null` when there is no such account. It then takes as long
 * as usual, so that the time does not reveal which addresses have one.
 * @param cost - what "as usual" means then
 */
export async function verifyPassword(
  password: string,
  stored: string | null,
  cost: PasswordCost = COST,
): Promise<boolean> {
  if (stored === null) {
    await deriveKey(password, randomBytes(16), cost);
    return false;
  }
  const [scheme, N, r, p, salt, key] = stored.split("$");
  if (scheme !== "scrypt" || !salt || !key) {
    throw new Error("A stored password hash cannot be read.");
  }
  const storedCost = { N: Number(N), r: Number(r), p: Number(p) };
  const actual = await deriveKey(password, decode(salt), storedCost);
  return timingSafeEqual(actual, decode(key));
}

function deriveKey(
  password: string,
  salt: Buffer,
  cost: PasswordCost,
): Promise<Buffer> {
  // The same letter can be typed as one character or two, as in "é".
  const text = password.normalize("NFKC");
  const options: ScryptOptions = {
    ...cost,
    maxmem: 256 * cost.N * cost.r,
  };
  return new Promise((resolve, reject) => {
    scrypt(text, salt, KEY_LENGTH, options, (error, key) =>
      error ? reject(error) : resolve(key),
    );
  });
}

function encode(bytes: Buffer): string {
  return bytes.toString("base64url");
}

function decode(text: string): Buffer {
  return Buffer.from(text, "base64url");
}
