import { expect, test, type Locator } from "@playwright/test";
import {
  alertOn,
  expectGoodPage,
  heading,
  host,
  openAsNewPerson,
  signIn,
  watchForProblems,
} from "./helpers";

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
  await expectGoodPage(page, "Write a recipe");
  await expect(page.getByLabel("Whose recipe is it?")).toHaveValue(
    "Grandma Test",
  );

  await page.getByLabel("Title").fill("Test köttbullar");
  await page.getByText("More details").click();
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
  const onion = page.getByRole("checkbox", { name: "1/2 onion" });
  await onion.check();
  await expectGoodPage(page, "Test köttbullar");
  await expect(onion).toBeChecked();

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

test("someone sees each problem beside its own box (BOOK-14)", async ({
  browser,
}) => {
  const page = await openAsNewPerson(browser, "Test Hurry");
  await page.getByRole("link", { name: "Write a recipe" }).click();
  await page.getByLabel("Title").fill(" ");
  await page.getByLabel("Steps").fill("Stir.\n".repeat(301));
  await page.getByRole("button", { name: "Save recipe" }).click();

  const title = page.getByLabel("Title");
  await expect(title).toHaveAccessibleDescription(/give the recipe a title/);
  await expect(title).toBeFocused();
  const steps = page.getByLabel("Steps");
  await expect(steps).toHaveAccessibleDescription(/at most 300 steps/);
  await expect(alertOn(page)).toHaveText(/title.*300 steps/);
  await expect(page.getByLabel("Ingredients")).not.toHaveAttribute(
    "aria-invalid",
  );
  await expectGoodPage(page, "Write a recipe");

  await title.fill("Test porridge");
  await steps.fill("Stir.");
  await page.getByText("More details").click();
  await page.getByLabel("Servings").evaluate((box: HTMLInputElement) => {
    // As a browser that does not know this limit would
    box.removeAttribute("maxlength");
    box.value = "8".repeat(201);
  });
  await page.getByText("More details").click();
  await page.getByRole("button", { name: "Save recipe" }).click();
  await expect(page.getByLabel("Servings")).toBeFocused();
  await expect(title).toHaveValue("Test porridge");
  await page.getByLabel("Servings").fill("8");
  await page.getByRole("button", { name: "Save recipe" }).click();
  await expect(heading(page)).toHaveText("Test porridge");
  await page.context().close();
});

test("someone writes a recipe with only a keyboard (QUA-2)", async ({
  browser,
  browserName,
}) => {
  const page = await openAsNewPerson(browser, "Test Typist");
  // Safari on a computer reaches links with this key, unless set otherwise.
  const next = browserName === "webkit" ? "Alt+Tab" : "Tab";
  const moveTo = async (target: Locator) => {
    await expect(target).toBeVisible();
    for (let i = 0; i < 25; i++) {
      await page.keyboard.press(next);
      const isThere = (element: Element) => element === document.activeElement;
      if (await target.evaluate(isThere)) return;
    }
    throw new Error("The keyboard does not reach this.");
  };

  await moveTo(page.getByRole("link", { name: "Write a recipe" }));
  await page.keyboard.press("Enter");
  await moveTo(page.getByLabel("Title"));
  await page.keyboard.type("Test waffles");
  await moveTo(page.getByLabel("Ingredients"));
  await page.keyboard.type("butter");
  await moveTo(page.locator("summary"));
  await page.keyboard.press("Enter");
  await moveTo(page.getByLabel("Servings"));
  await page.keyboard.type("8");
  await moveTo(page.getByRole("button", { name: "Save recipe" }));
  await page.keyboard.press("Enter");
  await expect(heading(page)).toHaveText("Test waffles");
  await moveTo(page.getByRole("checkbox", { name: "butter" }));
  await page.keyboard.press("Space");
  await expect(page.getByRole("checkbox", { name: "butter" })).toBeChecked();
  await page.context().close();
});

test("someone writes a recipe before any script has loaded", async ({
  browser,
}) => {
  const signedIn = await openAsNewPerson(browser, "Test Patience");
  const storageState = await signedIn.context().storageState();
  await signedIn.context().close();
  const context = await browser.newContext({
    javaScriptEnabled: false,
    storageState,
  });
  const page = await context.newPage();
  await page.goto("/");
  await page.getByRole("link", { name: "Write a recipe" }).click();
  await page.getByLabel("Title").fill("  ");
  await page.getByLabel("Ingredients").fill("rice\nmilk");
  await page.getByRole("button", { name: "Save recipe" }).click();
  // Nothing typed is lost, though no script could keep it (BOOK-14).
  await expect(alertOn(page)).toHaveText(/give the recipe a title/);
  await expect(page.getByLabel("Ingredients")).toHaveValue("rice\nmilk");
  await page.getByLabel("Title").fill("Test rice pudding");
  await page.getByText("More details").click();
  await page.getByLabel("Notes").fill("One almond");
  await page.getByRole("button", { name: "Save recipe" }).click();
  await expect(heading(page)).toHaveText("Test rice pudding");
  await expect(page.getByText("One almond")).toBeVisible();
  await context.close();
});
