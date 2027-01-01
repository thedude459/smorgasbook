import { describe, expect, it } from "vitest";
import {
  authenticatorLink,
  backupCodesOf,
  codeAt,
  findCodeStep,
  looksLikeAuthenticatorKey,
  newAuthenticatorKey,
} from "./authenticator";

// "12345678901234567890", the key in the examples of RFC 6238.
const key = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";

describe("codes from an authenticator app (ACC-10)", () => {
  it.each([
    [59, "287082"],
    [1111111109, "081804"],
    [1111111111, "050471"],
    [1234567890, "005924"],
    [2000000000, "279037"],
    [20000000000, "353130"],
  ])("agrees with RFC 6238 at %i seconds", (seconds, code) => {
    expect(codeAt(key, Math.floor(seconds / 30))).toBe(code);
  });

  it("accepts the code before and after, and no other", () => {
    const step = 60_000_000;
    const now = new Date(step * 30_000 + 1000);
    for (const near of [step - 1, step, step + 1]) {
      expect(findCodeStep(key, codeAt(key, near), now)).toBe(near);
    }
    for (const far of [step - 2, step + 2]) {
      expect(findCodeStep(key, codeAt(key, far), now)).toBeNull();
    }
    expect(findCodeStep(key, "", now)).toBeNull();
  });

  it("makes a new key each time, in the form that apps expect", () => {
    const keys = [newAuthenticatorKey(), newAuthenticatorKey()];
    expect(keys[0]).not.toBe(keys[1]);
    expect(keys.every(looksLikeAuthenticatorKey)).toBe(true);
    expect(looksLikeAuthenticatorKey("short")).toBe(false);
  });

  it("makes ten different backup codes, which belong to the key", () => {
    const codes = backupCodesOf(key);
    expect(new Set(codes).size).toBe(10);
    expect(codes.every((c) => /^[a-z2-7]{5}-[a-z2-7]{5}$/.test(c))).toBe(true);
    expect(backupCodesOf(key)).toEqual(codes);
    expect(backupCodesOf(newAuthenticatorKey())).not.toEqual(codes);
  });

  it("names the site and the person in the link for the app", () => {
    const link = authenticatorLink(key, {
      site: "book.example.com",
      email: "a+b@example.com",
    });
    expect(link).toBe(
      `otpauth://totp/Smorgasbook%20book.example.com:a%2Bb%40example.com?secret=${key}&issuer=Smorgasbook%20book.example.com`,
    );
  });
});
