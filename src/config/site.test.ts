import { afterEach, expect, it, vi } from "vitest";
import { openSite } from "./site";

afterEach(() => vi.unstubAllEnvs());

it("names a wrong setting, and opens once it is fixed (HOST-6)", async () => {
  vi.stubEnv("SITE_URL", "http://localhost:3000");
  vi.stubEnv("DATABASE_URL", "");
  await expect(openSite()).rejects.toThrow(/^DATABASE_URL/);

  vi.stubEnv("DATABASE_URL", "file::memory:");
  const site = await openSite();
  expect(await site.accounts.needsSetUp()).toBe(true);
  expect(await openSite()).toBe(site);
});
