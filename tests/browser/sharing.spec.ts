import { expect, test, type Page } from "@playwright/test";
import {
  alertOn,
  chooseFromMenu,
  expectGoodPage,
  heading,
  openAsNewPerson,
  row,
  watchForProblems,
} from "./helpers";

/** Looks at a recipe the way it goes on paper. */
async function expectCleanPrint(page: Page, line: string): Promise<void> {
  await page.emulateMedia({ media: "print" });
  await expect(heading(page)).toBeVisible();
  await expect(page.getByText(line)).toBeVisible();
  for (const role of ["button", "checkbox", "navigation", "link"] as const) {
    await expect(page.getByRole(role)).toHaveCount(0);
  }
  await expect(page.locator("summary:visible")).toHaveCount(0);
  await page.emulateMedia({ media: null });
}

test("a guest reads what a link opens, until it is turned off (SHR-5 to SHR-7)", async ({
  browser,
}) => {
  const page = await openAsNewPerson(browser, "Test Sharer");
  const people = { "Test plum cake": "Aunt Test", "Test hidden stew": "" };
  for (const [title, person] of Object.entries(people)) {
    await page.goto("/");
    await page.getByRole("link", { name: "Add a recipe" }).click();
    await page.getByLabel("What is it called?").fill(title);
    await page.getByLabel("Whose recipe is it?").fill(person);
    await row(page, "Ingredient 1").fill("plums");
    await page.getByRole("button", { name: "Save recipe" }).click();
    await expect(heading(page)).toHaveText(title);
  }
  await page.goto("/");
  await page.getByRole("link", { name: "Test plum cake" }).click();
  await page.getByRole("link", { name: "Share", exact: true }).click();
  await page.getByRole("button", { name: "Make a link" }).click();
  const link = page.getByLabel("Link to pass on");
  await expect(link).toHaveValue(/\/shared\/[\w-]{43}$/);
  await expectGoodPage(page, "Share by link");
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
  await expect(guest.getByRole("button")).toHaveText(["Print this recipe"]);
  await expect(guest.getByRole("link")).toHaveCount(0);
  expect(await guest.content()).not.toMatch(/Test Sharer|hidden stew/);

  // On paper there is nothing to press, and ticks are gone (BOOK-7, SHR-9).
  const rootSize = await guest.evaluate(
    () => getComputedStyle(document.documentElement).fontSize,
  );
  expect(rootSize).toBe("20px");
  await guest.evaluate(() => {
    window.print = () => document.body.setAttribute("data-printed", "yes");
  });
  await guest.getByRole("button", { name: "Print this recipe" }).click();
  await expect(guest.locator("body")).toHaveAttribute("data-printed", "yes");
  await expectCleanPrint(guest, "plums");

  await page.getByRole("link", { name: "Back to the recipe" }).click();
  await expectGoodPage(page, "Test plum cake");
  await expectCleanPrint(page, "plums");
  await page.getByRole("link", { name: "Shared", exact: true }).click();
  await page.getByRole("link", { name: "Show it as a QR code" }).click();
  await expectGoodPage(page, "Test plum cake");
  await expect(
    page.getByRole("img", { name: "QR code that opens Test plum cake" }),
  ).toBeVisible();

  await page.goto("/");
  await page.getByRole("link", { name: "Share", exact: true }).click();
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
  await guest.getByRole("link", { name: "Aunt Test", exact: true }).click();
  await expectGoodPage(guest, "Aunt Test");
  await expect(guest.getByText("1 recipe in My cookbook")).toBeVisible();
  await expect(guest.getByText("Test hidden stew")).toHaveCount(0);
  await guest.getByRole("link", { name: "All recipes" }).click();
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

  // The link to a deleted recipe would work again after restoring it.
  await page.getByRole("link", { name: "Test plum cake" }).click();
  await page.getByRole("link", { name: "Back to the recipe" }).click();
  await chooseFromMenu(page, "Delete this recipe");
  await page.getByRole("button", { name: "Delete recipe" }).click();
  await expect(heading(page)).toHaveText("Deleted recipes");
  await page.getByRole("link", { name: "Back to the cookbook" }).click();
  await page.getByRole("link", { name: "Share", exact: true }).click();
  await expect(page.getByText("None are shared.")).toBeVisible();
  await expectGoodPage(page, "Share by link");
  const turnOff = { name: "Turn off the link to Test plum cake" };
  await page.getByRole("button", turnOff).click();
  await expect(page.getByText("Test plum cake")).toHaveCount(0);
  await page.goto("/");
  await chooseFromMenu(page, "Deleted recipes");
  await page.getByRole("button", { name: "Restore Test plum cake" }).click();
  await expect(heading(page)).toHaveText("Test plum cake");
  expect((await guest.goto(toRecipe))!.status()).toBe(404);
  await guest.context().close();
  await page.context().close();
});
