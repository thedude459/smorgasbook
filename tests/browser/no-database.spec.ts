import { globSync } from "node:fs";
import { expect, test } from "@playwright/test";

/** Pages that may use the database before anyone signs in, and why. */
const exceptions: Record<string, string> = {
  "/setup": "Linked only until the host removes SETUP_CODE",
  "/join/[secret]": "Has to look up the invitation",
  "/reset/[secret]": "Has to look up the reset link",
};

// Found by itself, so that a new page or route cannot be forgotten.
const paths = globSync("src/app/**/{page.tsx,route.ts}")
  .map((file) => file.replace(/^src\/app/, "").replace(/\/[^/]+$/, "") || "/")
  .sort();

const unreachable = /cannot be reached right now/;

test("every page is checked", () => {
  expect(paths).toContain("/sign-in");
  expect(paths).toEqual(expect.arrayContaining(Object.keys(exceptions)));
});

for (const path of paths) {
  const mayUse = path in exceptions;
  const title = mayUse
    ? `${path} says when the database is unreachable`
    : `${path} does not wake the database for strangers and bots`;
  test(title, async ({ page }) => {
    await page.goto(path.replace(/\[[^\]]+\]/g, "made-up"));
    if (mayUse) {
      await expect(page.locator("p[role=alert]")).toHaveText(unreachable);
    } else {
      // This site has no database, so a page that asked for it would fail.
      await expect(page).toHaveURL("/sign-in");
      await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible();
    }
  });
}

test("bots are asked to stay away, and wrong addresses cost nothing", async ({
  page,
}) => {
  await page.goto("/nothing-here");
  await expect(page.getByRole("heading")).toHaveText("There is nothing here");
  const robots = await page.request.get("/robots.txt");
  expect(await robots.text()).toContain("Disallow: /");
});

test("signing in says when the database is unreachable", async ({ page }) => {
  await page.goto("/sign-in");
  await page.getByLabel("Email address").fill("someone@example.com");
  await page.getByLabel("Password").fill("some password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.locator("p[role=alert]")).toHaveText(unreachable);
});
