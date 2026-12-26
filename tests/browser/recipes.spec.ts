import { expect, test } from "@playwright/test";
import {
  alertOn,
  expectGoodPage,
  heading,
  signIn,
  watchForProblems,
} from "./helpers";

const host = { email: "host@example.com", password: "host password one" };

test("someone writes and edits a recipe (BOOK-1 to 3, LANG-1)", async ({
  page,
}) => {
  const problems: string[] = [];
  watchForProblems(page, problems);
  await page.goto("/");
  await signIn(page, host);
  await expectGoodPage(page, "My cookbook");
  await expect(page.getByText("no recipes here yet")).toBeVisible();

  await page.getByRole("link", { name: "Write a recipe" }).click();
  await expectGoodPage(page, "Write a recipe");
  await page.getByLabel("Whose recipe is it?").fill("Grandma Test");
  await page.getByLabel("Title").fill("   ");
  await page.getByRole("button", { name: "Save recipe" }).click();
  await expect(alertOn(page)).toHaveText(/give the recipe a title/);
  await expect(page.getByLabel("Whose recipe is it?")).toHaveValue(
    "Grandma Test",
  );

  await page.getByLabel("Title").fill("Test köttbullar");
  await page.getByLabel("The story").fill("Every winter.\n<b>Always</b>.");
  await page
    .getByLabel("Ingredients")
    .fill("butter the size of an egg\n1/2 onion");
  await page.getByLabel("Steps").fill("Mix.\nFry until brown.");
  await page.getByLabel("Servings").fill("4 to 6");
  await page.getByLabel("Language").selectOption("Swedish");
  await page.getByRole("button", { name: "Save recipe" }).click();
  await expectGoodPage(page, "Test köttbullar");
  await expect(page).toHaveTitle("Test köttbullar · Smorgasbook");
  await expect(heading(page)).toHaveAttribute("lang", "sv");
  await expect(page.getByText("butter the size of an egg")).toBeVisible();
  await expect(page.getByText("<b>Always</b>.")).toBeVisible();

  await page.getByRole("link", { name: "Edit recipe" }).click();
  await expectGoodPage(page, "Edit recipe");
  await expect(page.getByLabel("Ingredients")).toHaveValue(
    "butter the size of an egg\n1/2 onion",
  );

  // The same person, editing in another tab, saves first.
  const other = await page.context().newPage();
  await other.goto(page.url());
  await other.getByLabel("Servings").fill("8");
  await other.getByRole("button", { name: "Save changes" }).click();
  await expect(other.getByText("8", { exact: true })).toBeVisible();

  await page.getByLabel("Notes").fill("Good with lingonberries");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(alertOn(page)).toHaveText(/nothing was saved/);
  await expect(page.getByLabel("Notes")).toHaveValue("Good with lingonberries");
  await page.reload();
  await expect(page.getByLabel("Servings")).toHaveValue("8");
  await page.getByLabel("Notes").fill("Good with lingonberries");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Good with lingonberries")).toBeVisible();

  await page.getByRole("link", { name: "Back to the cookbook" }).click();
  await expectGoodPage(page, "My cookbook");
  await expect(page.getByRole("link", { name: /köttbullar/ })).toBeVisible();
  expect(problems).toEqual([]);
});
