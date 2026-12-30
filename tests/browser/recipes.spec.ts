import { expect, test, type Locator } from "@playwright/test";
import {
  alertOn,
  chooseFromMenu,
  expectGoodPage,
  heading,
  host,
  openAsNewPerson,
  row,
  signIn,
  watchForProblems,
} from "./helpers";

// Each story has a person of its own, so none waits for another.
test.describe.configure({ mode: "parallel" });

test("someone writes and edits a recipe (BOOK-1 to 3, LANG-1)", async ({
  page,
}) => {
  const problems: string[] = [];
  watchForProblems(page, problems);
  await page.goto("/");
  await signIn(page, host);
  await expectGoodPage(page, "My cookbook");
  await expect(page.getByText("no recipes here yet")).toBeVisible();

  await page.getByRole("link", { name: /start of a tradition/ }).click();
  await expect(
    page.getByLabel("What is the story?"),
  ).toHaveAccessibleDescription(/worth making again/);
  await page.getByRole("link", { name: "Back to the cookbook" }).click();

  await page.getByRole("link", { name: "Add a recipe" }).click();
  await expectGoodPage(page, "Add a recipe");
  await page.getByLabel("Whose recipe is it?").fill("Grandma Test");
  await page.getByLabel("What is it called?").fill("   ");
  await page.getByRole("button", { name: "Save recipe" }).click();
  await expect(alertOn(page)).toHaveText(/give the recipe a title/);
  await expectGoodPage(page, "Add a recipe");
  await expect(page.getByLabel("Whose recipe is it?")).toHaveValue(
    "Grandma Test",
  );

  await page.getByLabel("What is it called?").fill("Test köttbullar");
  await page.getByText("More details").click();
  await page
    .getByLabel("What is the story?")
    .fill("Every winter.\n<b>Always</b>.");
  await row(page, "Ingredient 1").fill("butter the size of an egg\n1/2 onion");
  await row(page, "Step 1").fill("Mix.\nFry until brown.");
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

  await page.getByRole("link", { name: "Edit", exact: true }).click();
  await expectGoodPage(page, "Edit recipe");
  await expect(row(page, "Ingredient 1")).toHaveValue(
    "butter the size of an egg",
  );
  await expect(row(page, "Ingredient 2")).toHaveValue("1/2 onion");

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
  await expect(page.getByText("1 recipe from 1 person")).toBeVisible();
  await expect(page.getByText("Every winter.")).toBeVisible();
  expect(problems).toEqual([]);
});

test("someone sees each problem beside its own box (BOOK-14)", async ({
  browser,
}) => {
  const page = await openAsNewPerson(browser, "Test Hurry");
  await page.getByRole("link", { name: "Add a recipe" }).click();
  await page.getByLabel("What is it called?").fill(" ");
  await row(page, "Step 1").fill("Stir.\n".repeat(301));
  await page.getByRole("button", { name: "Save recipe" }).click();

  const title = page.getByLabel("What is it called?");
  await expect(title).toHaveAccessibleDescription(/give the recipe a title/);
  await expect(title).toBeFocused();
  const steps = row(page, "Step 1");
  await expect(steps).toHaveAccessibleDescription(/at most 300 steps/);
  await expect(alertOn(page)).toHaveText(/title.*300 steps/);
  await expect(row(page, "Ingredient 1")).not.toHaveAttribute("aria-invalid");
  await expectGoodPage(page, "Add a recipe");

  await title.fill("Test porridge");
  await page
    .getByRole("button", { name: "Move or remove step 1", exact: true })
    .click();
  await page.getByRole("button", { name: "Remove", exact: true }).click();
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

test("someone writes a recipe row by row (BOOK-12)", async ({ browser }) => {
  const page = await openAsNewPerson(browser, "Test Rows");
  await page.getByRole("link", { name: "Add a recipe" }).click();
  await page.getByLabel("What is it called?").fill("Test meatballs");
  await row(page, "Ingredient 1").fill("beef\n\n  crumbs\nsalt");
  await expect(row(page, "Ingredient 3")).toBeFocused();

  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await button("Move or remove ingredient 3").click();
  await button("Move up").click();
  await expect(row(page, "Ingredient 2")).toHaveValue("salt");
  await button("Remove").click();
  await expect(row(page, "Ingredient 2")).toHaveValue("crumbs");
  await expect(page.getByRole("status")).toContainText(["Removed “salt”."]);
  await expectGoodPage(page, "Add a recipe");
  await button("Undo").click();
  await expect(row(page, "Ingredient 2")).toHaveValue("salt");
  await expect(row(page, "Ingredient 2")).toBeFocused();

  await button("+ Add heading").first().click();
  await expect(row(page, "Heading")).toBeFocused();
  await row(page, "Heading").fill("For the sauce");
  await button("+ Add ingredient").click();
  await row(page, "Ingredient 4").fill("cream");
  await row(page, "Step 1").fill("Fry.\n# Sauce\nStir.");
  await expectGoodPage(page, "Add a recipe");
  await button("Save recipe").click();

  await expectGoodPage(page, "Test meatballs");
  await expect(page.getByRole("checkbox")).toHaveCount(4);
  await expect(
    page.getByRole("heading", { name: "For the sauce", level: 3 }),
  ).toBeVisible();
  await expect(
    page.getByRole("listitem").filter({ hasText: "Stir." }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Edit", exact: true }).click();
  await expect(row(page, "Heading").first()).toHaveValue("For the sauce");
  await expect(row(page, "Ingredient 4")).toHaveValue("cream");
  await expect(row(page, "Step 2")).toHaveValue("Stir.");
  await page.context().close();
});

test("someone gets help typing, from their own cookbook only (BOOK-13)", async ({
  browser,
}) => {
  const page = await openAsNewPerson(browser, "Test Helped");
  const offer = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const write = page.getByRole("link", { name: "Add a recipe" });
  await write.click();
  await page.getByLabel("What is it called?").fill("Test cloudberry cake");
  await page.getByLabel("Whose recipe is it?").fill("Great-aunt Test");
  const first = row(page, "Ingredient 1");
  await first.pressSequentially("1");
  await offer("½").click();
  await first.pressSequentially(" cup but");
  await offer("buttermilk").click();
  await expect(first).toHaveValue("1½ cup buttermilk ");
  await expect(first).toBeFocused();
  await first.press("Enter");
  await row(page, "Ingredient 2").fill("2 dl cloudberries");
  await page.getByText("More details").click();
  await offer("30 minutes").first().click();
  await expect(page.getByLabel("Preparation time")).toHaveValue("30 minutes");
  await expectGoodPage(page, "Add a recipe");
  await offer("Save recipe").click();
  await expect(heading(page)).toHaveText("Test cloudberry cake");

  await page.getByRole("link", { name: "Back to the cookbook" }).click();
  await write.click();
  await offer("Great-aunt Test").click();
  await expect(page.getByLabel("Whose recipe is it?")).toHaveValue(
    "Great-aunt Test",
  );
  await first.pressSequentially("clo");
  await expect(offer("cloudberries")).toBeVisible();
  await page.context().close();

  // Nobody else is offered what this cookbook says.
  const other = await openAsNewPerson(browser, "Test Stranger");
  await other.getByRole("link", { name: "Add a recipe" }).click();
  await row(other, "Ingredient 1").pressSequentially("clo");
  await expect(other.getByRole("button", { name: "cloves" })).toBeVisible();
  expect(await other.content()).not.toMatch(/cloudberries|Great-aunt/);
  await other.context().close();
});

test("what someone types while scripts are still loading is kept", async ({
  browser,
}) => {
  const page = await openAsNewPerson(browser, "Test Early");
  await page.getByRole("link", { name: "Add a recipe" }).click();
  await expect(heading(page)).toHaveText("Add a recipe");
  let release = () => {};
  const typed = new Promise<void>((resolve) => (release = resolve));
  await page.route("**/*.js*", async (route) => {
    await typed;
    await route.continue();
  });
  await page.reload({ waitUntil: "commit" });
  await page.getByLabel("What is it called?").fill("Test early tea");
  await page.getByLabel("What goes in?").fill("tea\nmilk");
  release();
  await expect(row(page, "Ingredient 2")).toHaveValue("milk");
  await expect(row(page, "Ingredient 2")).toBeFocused();
  await expect(page.getByLabel("What is it called?")).toHaveValue(
    "Test early tea",
  );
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

  await moveTo(page.getByRole("link", { name: "Add a recipe" }));
  await page.keyboard.press("Enter");
  await moveTo(page.getByLabel("What is it called?"));
  await page.keyboard.type("Test waffles");
  await moveTo(row(page, "Ingredient 1"));
  await page.keyboard.type("butter");
  await page.keyboard.press("Enter");
  await page.keyboard.type("eggs");
  await page.keyboard.press("Enter");
  // Backspace in an empty row goes back to the one before.
  await page.keyboard.press("Backspace");
  await expect(row(page, "Ingredient 2")).toBeFocused();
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
  await page.getByRole("link", { name: "Add a recipe" }).click();
  await page.getByLabel("What is it called?").fill("  ");
  await page.getByLabel("What goes in?").fill("rice\n# Top\nmilk");
  await page.getByRole("button", { name: "Save recipe" }).click();
  // Nothing typed is lost, though no script could keep it (BOOK-14).
  await expect(alertOn(page)).toHaveText(/give the recipe a title/);
  await expect(page.getByLabel("What goes in?")).toHaveValue(
    "rice\n# Top\nmilk",
  );
  await page.getByLabel("What is it called?").fill("Test rice pudding");
  await page.getByText("More details").click();
  await page.getByLabel("Notes").fill("One almond");
  await page.getByRole("button", { name: "Save recipe" }).click();
  await expect(heading(page)).toHaveText("Test rice pudding");
  await expect(page.getByText("One almond")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Top" })).toBeVisible();
  await chooseFromMenu(page, "Delete this recipe");
  await page.getByRole("button", { name: "Delete recipe" }).click();
  await expect(heading(page)).toHaveText("Deleted recipes");
  await context.close();
});

test("the menu opens and closes with only a keyboard (QUA-2)", async ({
  browser,
}) => {
  const page = await openAsNewPerson(browser, "Test Menu User");
  const more = page.getByRole("button", { name: "More", exact: true });
  const deleted = page.getByRole("link", { name: "Deleted recipes" });
  await expect(deleted).toBeHidden();
  await more.focus();
  await page.keyboard.press("Enter");
  await expect(deleted).toBeVisible();
  await expectGoodPage(page, "My cookbook");
  await page.keyboard.press("Escape");
  await expect(deleted).toBeHidden();
  await expect(more).toBeFocused();
  await page.context().close();
});

test("someone sees what each person cooks (BOOK-18)", async ({ browser }) => {
  const page = await openAsNewPerson(browser, "Test Gatherer");
  await chooseFromMenu(page, "Download or restore");
  const recipes = [..."ABCDEFGH"].map((letter) => ({
    name: `Test soup ${letter}`,
    author: { name: `Cook ${letter}` },
  }));
  recipes.push({ name: "Test stew", author: { name: "cook h" } });
  await page.getByLabel("The downloaded file").setInputFiles({
    name: "cookbook.html",
    mimeType: "text/html",
    buffer: Buffer.from(
      `<script type="application/ld+json" id="smorgasbook-1">${JSON.stringify({ "@graph": recipes })}</script>`,
    ),
  });
  await page.getByRole("button", { name: "Restore from this file" }).click();
  await expect(page.getByText("Recipes added: 9.")).toBeVisible();
  await page.getByRole("link", { name: "Back to the cookbook" }).click();

  const plates = page.getByRole("list", { name: "People" }).getByRole("link");
  await expect(plates).toHaveCount(6);
  await expect(plates.first()).toHaveText(/Cook H$/);
  await page.getByRole("link", { name: "Show all 8 people" }).click();
  await expect(plates).toHaveCount(8);
  await expectGoodPage(page, "My cookbook");

  await plates.first().click();
  await expectGoodPage(page, "Cook H");
  await expect(page.getByText("2 recipes in My cookbook")).toBeVisible();
  await expect(page.getByRole("link", { name: /^Test s/ })).toHaveCount(2);
  // Addresses end up in logs, so names stay out of them.
  expect(page.url()).toMatch(/\?from=[\w-]+$/);
  expect(page.url()).not.toMatch(/cook h|Cook%20H/i);
  await page.context().close();
});
