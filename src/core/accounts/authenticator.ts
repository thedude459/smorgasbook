import { createHmac, randomBytes } from "node:crypto";

/*
 * Codes from an authenticator app, as RFC 6238 describes them. The apps know
 * only its usual form for certain: SHA-1, 6 digits, and a new code every 30
 * seconds.
 */
const STEP_MS = 30_000;
const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const BACKUP_CODES = 10;

/** Makes the key that an authenticator app and this site share. */
export function newAuthenticatorKey(): string {
  return toBase32(randomBytes(20));
}

/** @returns whether a text has the form of {@link newAuthenticatorKey} */
export function looksLikeAuthenticatorKey(text: string): boolean {
  return /^[A-Z2-7]{32}$/.test(text);
}

/**
 * Finds out when a code was made. The one before and the one after are right
 * too, because clocks differ and typing takes time.
 *
 * @returns the number of its 30 seconds, or `null` if the code is wrong
 */
export function findCodeStep(
  key: string,
  code: string,
  now: Date,
): number | null {
  const current = Math.floor(now.getTime() / STEP_MS);
  const steps = [current, current - 1, current + 1];
  return steps.find((step) => codeAt(key, step) === code) ?? null;
}

/** The code that an app shows during one step of 30 seconds. */
export function codeAt(key: string, step: number): string {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const digest = createHmac("sha1", fromBase32(key)).update(counter).digest();
  const offset = digest[digest.length - 1]! & 0xf;
  const number = digest.readUInt32BE(offset) & 0x7fffffff;
  return String(number % 1_000_000).padStart(6, "0");
}

/**
 * The codes to write down, for when the app is lost. Each works once.
 *
 * They follow from the key, so that the page can show them before the person
 * confirms. That gives nothing away, because whoever has the key can make
 * every other code too.
 */
export function backupCodesOf(key: string): string[] {
  return Array.from({ length: BACKUP_CODES }, (_, index) => {
    const digest = createHmac("sha256", fromBase32(key))
      .update(`backup code ${index}`)
      .digest();
    const letters = toBase32(digest).slice(0, 10).toLowerCase();
    return `${letters.slice(0, 5)}-${letters.slice(5)}`;
  });
}

/** The link that puts a key in an app, also as a QR code. */
export function authenticatorLink(
  key: string,
  { site, email }: { site: string; email: string },
): string {
  // Some apps replace an entry with the same names, so each site has its own.
  const issuer = `Smorgasbook ${site}`;
  const label = `${encodeURIComponent(issuer)}:${encodeURIComponent(email)}`;
  return `otpauth://totp/${label}?secret=${key}&issuer=${encodeURIComponent(issuer)}`;
}

/** Writes bytes as the letters and digits of RFC 4648, without "=". */
function toBase32(bytes: Buffer): string {
  const bits = [...bytes].map((byte) => byte.toString(2).padStart(8, "0"));
  const groups = bits.join("").match(/.{5}/g) ?? [];
  return groups.map((group) => LETTERS[parseInt(group, 2)]).join("");
}

function fromBase32(text: string): Buffer {
  const bits = [...text].map((letter) =>
    LETTERS.indexOf(letter).toString(2).padStart(5, "0"),
  );
  const bytes = bits.join("").match(/.{8}/g) ?? [];
  return Buffer.from(bytes.map((byte) => parseInt(byte, 2)));
}
