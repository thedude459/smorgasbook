import { expect, test } from "@playwright/test";
import { findPaths } from "./helpers";

/** Pages that may use the database before anyone signs in, and why. */
const exceptions: Record<string, string> = {
  "/setup": "Linked only while the site is new",
  "/join/[secret]": "Has to look up the invitation, if it could be one",
  "/reset/[secret]": "Has to look up the reset link, if it could be one",
  "/shared/[secret]": "Has to look up the share link, if it could be one",
  "/shared/[secret]/recipes/[recipeId]":
    "Has to look up the share link, if it could be one",
  "/shared/[secret]/recipes/[recipeId]/scans/[scanId]":
    "Has to look up the share link, if it could be one",
};

const paths = findPaths();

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
    await page.goto(path.replace(/\[[^\]]+\]/g, "x".repeat(43)));
    if (mayUse) {
      // Browsers show an answer without a page, such as a scan's, in a "pre".
      const problem = page.locator("p[role=alert], body > pre");
      await expect(problem).toHaveText(unreachable);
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
  const front = await page.request.get("/", { maxRedirects: 0 });
  expect(front.headers()["location"]).toBe("/sign-in");
  expect((await front.text()).length).toBeLessThan(50);
  const icon = await page.request.get("/favicon.ico");
  expect(icon.headers()["content-type"]).toBe("image/svg+xml");
  const robots = await page.request.get("/robots.txt");
  expect(await robots.text()).toContain("Disallow: /");
});

test("a share link that cannot be one costs nothing", async ({ page }) => {
  for (const path of ["/shared/made-up", "/shared/made-up/recipes/made-up"]) {
    const response = await page.goto(path);
    expect(response!.status()).toBe(404);
    await expect(page.getByRole("heading")).toHaveText(
      "This link does not work",
    );
  }
  // A scan has no page of its own to say so.
  const scan = "/shared/made-up/recipes/made-up/scans/made-up";
  expect((await page.request.get(scan)).status()).toBe(404);
});

test("an invitation or reset link that cannot be one costs nothing", async ({
  page,
}) => {
  for (const path of ["/join/made-up", "/reset/made-up"]) {
    await page.goto(path);
    await expect(page.getByRole("heading")).toHaveText(/no longer works/);
    await expect(page.getByText("part of it is missing")).toBeVisible();
  }
});

test("a made-up session costs nothing", async ({ page, baseURL }) => {
  const cookie = { name: "session", url: baseURL! };
  await page.context().addCookies([{ ...cookie, value: "made-up" }]);
  await page.goto("/");
  await expect(page).toHaveURL("/sign-in");
  // One that could be real has to be looked up. So the name above is right.
  const value = "x".repeat(43);
  await page.context().addCookies([{ ...cookie, value }]);
  await page.goto("/");
  await expect(page.locator("p[role=alert]")).toHaveText(unreachable);
});

test("signing in says when the database is unreachable", async ({ page }) => {
  await page.goto("/sign-in");
  await page.getByLabel("Email address").fill("someone@example.com");
  await page.getByLabel("Password").fill("some password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.locator("p[role=alert]")).toHaveText(unreachable);
});

test("a form sent from another site is refused", async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto("/sign-in");
  const fields = await page
    .locator("main form input")
    .evaluateAll((inputs) =>
      inputs.map((input) => [
        (input as HTMLInputElement).name,
        (input as HTMLInputElement).value || "someone@example.com",
      ]),
    );
  const send = (origin: string, changes = {}) =>
    page.request.post("/sign-in", {
      headers: { origin },
      multipart: { ...Object.fromEntries(fields), ...changes },
    });
  const { origin: ownOrigin } = new URL(page.url());
  expect(await (await send(ownOrigin)).text()).toMatch(unreachable);

  // The token is a lock of its own, even if the origin looks right.
  for (const token of ["", "made.up"]) {
    const forged = await send(ownOrigin, { csrf_token: token });
    expect(await forged.text()).toMatch(/open for too long/);
  }
  for (const origin of ["https://other.example", "null"]) {
    const forged = await send(origin);
    expect(forged.status()).toBe(500);
    expect(await forged.text()).not.toMatch(unreachable);
  }
  await context.close();
});

test("pages tell the browser to protect them", async ({ page }) => {
  const headers = (await page.request.get("/sign-in")).headers();
  expect(headers["content-security-policy"]).toContain("default-src 'self'");
  expect(headers["content-security-policy"]).toContain("object-src 'none'");
  expect(headers["content-security-policy"]).not.toMatch(/unsafe|\*|data:/);
  expect(headers).toMatchObject({
    "cross-origin-embedder-policy": "require-corp",
    "cross-origin-opener-policy": "same-origin",
    "cross-origin-resource-policy": "same-origin",
    "permissions-policy": expect.stringContaining("camera=()"),
    "referrer-policy": "same-origin",
    "x-content-type-options": "nosniff",
  });
});
