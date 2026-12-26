import { expect, test } from "@playwright/test";
import {
  alertOn,
  expectGoodPage,
  heading,
  openAsNewPerson,
  row,
  watchForProblems,
} from "./helpers";

test("a guest reads what a link opens, until it is turned off (SHR-5 to SHR-7)", async ({
  browser,
}) => {
  const page = await openAsNewPerson(browser, "Test Sharer");
  for (const title of ["Test plum cake", "Test hidden stew"]) {
    await page.goto("/");
    await page.getByRole("link", { name: "Write a recipe" }).click();
    await page.getByLabel("Title").fill(title);
    await row(page, "Ingredient 1").fill("plums");
    await page.getByRole("button", { name: "Save recipe" }).click();
    await expect(heading(page)).toHaveText(title);
  }
  await page.goto("/");
  await page.getByRole("link", { name: "Test plum cake" }).click();
  await page.getByText("Share by link…").click();
  await page.getByRole("button", { name: "Make a link" }).click();
  const link = page.getByLabel("Link to pass on");
  await expect(link).toHaveValue(/\/shared\/[\w-]{43}$/);
  await expectGoodPage(page, "Test plum cake");
  const toRecipe = await link.inputValue();

  // Someone without an account, in a browser of their own
  const problems: string[] = [];
  const guest = await (await browser.newContext()).newPage();
  watchForProblems(guest, problems);
  const response = await guest.goto(toRecipe);
  expect(response!.headers()).toMatchObject({
    "referrer-policy": "same-origin",
    "x-robots-tag": "noindex, nofollow",
    "cache-control": expect.stringContaining("no-store"),
  });
  await expectGoodPage(guest, "Test plum cake");
  await guest.getByRole("checkbox", { name: "plums" }).check();
  await expect(guest.getByRole("button")).toHaveCount(0);
  await expect(guest.getByRole("link")).toHaveCount(0);
  expect(await guest.content()).not.toMatch(/Test Sharer|hidden stew/);

  await page.goto("/");
  await page.getByText("More…").click();
  await page.getByRole("link", { name: "Share by link" }).click();
  await expectGoodPage(page, "Share by link");
  await expect(
    page.getByRole("link", { name: "Test plum cake" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Make a link" }).click();
  await expect(link).toHaveValue(/\/shared\//);
  const toCookbook = await link.inputValue();
  expect(toCookbook).not.toBe(toRecipe);
  await guest.goto(toCookbook);
  await expectGoodPage(guest, "My cookbook");
  await guest.getByRole("link", { name: "Test hidden stew" }).click();
  await expectGoodPage(guest, "Test hidden stew");
  const inCookbook = guest.url();
  expect(problems).toEqual([]);

  // The link to one recipe does not open another.
  const other = inCookbook.replace(toCookbook, toRecipe);
  expect((await guest.goto(other))!.status()).toBe(404);
  await expect(heading(guest)).toHaveText("This link does not work");

  await page.getByRole("button", { name: "Turn off the link" }).click();
  await expect(page.getByRole("button", { name: "Make a link" })).toBeVisible();
  for (const off of [toCookbook, inCookbook]) {
    expect((await guest.goto(off))!.status()).toBe(404);
  }
  await expectGoodPage(guest, "This link does not work");
  expect((await guest.goto(toRecipe))!.status()).toBe(200);
  await expect(alertOn(page)).toHaveCount(0);
  await guest.context().close();
  await page.context().close();
});
