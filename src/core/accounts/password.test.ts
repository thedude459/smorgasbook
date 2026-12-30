import { describe, expect, it } from "vitest";
import { hashPassword, verifyPassword } from "./password";

/** The real cost is slow on purpose, and too slow here on a busy computer. */
const cheap = { N: 1024, r: 8, p: 1 };

describe("password hashes (ACC-2)", () => {
  it("costs a guess as much as OWASP advises", async () => {
    const hash = await hashPassword("smörgås med ost");
    expect(hash).toMatch(/^scrypt\$65536\$8\$2\$/);
    expect(await verifyPassword("smörgås med ost", hash)).toBe(true);
  }, 60_000);

  it("accepts the right password and no other", async () => {
    const hash = await hashPassword("smörgås med ost", cheap);
    expect(hash).not.toContain("ost");
    expect(await verifyPassword("smörgås med ost", hash)).toBe(true);
    expect(await verifyPassword("smorgas med ost", hash)).toBe(false);
  });

  it("accepts the same letters however the keyboard sent them", async () => {
    const hash = await hashPassword("cr\u00e8me br\u00fbl\u00e9e", cheap);
    expect(await verifyPassword("cre\u0300me bru\u0302le\u0301e", hash)).toBe(
      true,
    );
  });

  it("gives two people with one password different hashes", async () => {
    expect(await hashPassword("the same one", cheap)).not.toBe(
      await hashPassword("the same one", cheap),
    );
  });

  it("still accepts a hash made with an earlier cost", async () => {
    const stored =
      "scrypt$1024$8$1$c2FsdA$" + (await cheapKey("an old password"));
    expect(await verifyPassword("an old password", stored)).toBe(true);
  });

  it("does not accept a hash it cannot read", async () => {
    await expect(verifyPassword("x", "md5$abc")).rejects.toThrow(/cannot be/);
  });
});

async function cheapKey(password: string): Promise<string> {
  const { scryptSync } = await import("node:crypto");
  return scryptSync(password, "salt", 32, cheap).toString("base64url");
}
