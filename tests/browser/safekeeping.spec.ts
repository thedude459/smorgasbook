import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import {
  alertOn,
  chooseFromMenu,
  expectGoodPage,
  heading,
  openAsNewPerson,
  watchForProblems,
  row,
} from "./helpers";

test.describe.configure({ mode: "serial" });

let page: Page;
let downloaded: string;
const problems: string[] = [];

test.beforeAll(async ({ browser }) => {
  // Someone new, whose cookbook no other story uses
  page = await openAsNewPerson(browser, "Test Keeper");
  watchForProblems(page, problems);
  await page.getByRole("link", { name: "Add a recipe" }).click();
  await page.getByLabel("What is it called?").fill("Test pea soup");
  await page.getByText("More details").click();
  await page.getByLabel("What is the story?").fill("</script><b>Thursdays</b>");
  await row(page, "Ingredient 1").fill("yellow peas\nsalt pork");
  await page.getByRole("button", { name: "Save recipe" }).click();
  await expect(heading(page)).toHaveText("Test pea soup");
});

test.afterAll(async () => {
  await page.context().close();
});

test("someone undoes a delete (BOOK-10)", async () => {
  await chooseFromMenu(page, "Delete this recipe");
  await expectGoodPage(page, "Delete this recipe");
  await page.getByRole("button", { name: "Delete recipe" }).click();
  await expectGoodPage(page, "Deleted recipes");
  await page.getByRole("button", { name: "Restore Test pea soup" }).click();
  await expect(heading(page)).toHaveText("Test pea soup");
  await page.getByRole("link", { name: "Back to the cookbook" }).click();
  await expect(page.getByRole("link", { name: "Test pea soup" })).toBeVisible();
  await chooseFromMenu(page, "Deleted recipes");
  await expect(page.getByText("There are none.")).toBeVisible();
});

test("someone downloads their cookbook (BOOK-8)", async ({ browser }) => {
  await page.getByRole("link", { name: "Back to the cookbook" }).click();
  await chooseFromMenu(page, "Download or restore");
  await expectGoodPage(page, "Download or restore");
  const download = page.waitForEvent("download");
  await page.getByRole("link", { name: "Download the cookbook" }).click();
  expect((await download).suggestedFilename()).toMatch(
    /^My-cookbook-\d{4}-\d\d-\d\d\.html$/,
  );
  downloaded = readFileSync(await (await download).path(), "utf8");

  // It reads well by itself, without the app or its scripts.
  const alone = await (await browser.newContext({ offline: true })).newPage();
  await alone.setContent(downloaded);
  await expect(heading(alone)).toHaveText("My cookbook");
  await expect(alone.getByText("yellow peas")).toBeVisible();
  await expect(alone.getByText("</script><b>Thursdays</b>")).toBeVisible();
  await alone.context().close();
});

test("someone restores it into another cookbook (BOOK-9)", async () => {
  await page.getByRole("link", { name: "Families" }).click();
  await page.getByLabel("Name of the family").fill("The Test Keepers");
  await page.getByRole("button", { name: "Start a family" }).click();
  await page.getByRole("link", { name: "Open the cookbook" }).click();
  await expect(page.getByText("no recipes here yet")).toBeVisible();
  await chooseFromMenu(page, "Download or restore");

  const file = page.getByLabel("The downloaded file");
  const restore = page.getByRole("button", { name: "Restore from this file" });
  const choose = (text: string) =>
    file.setInputFiles({
      name: "cookbook.html",
      mimeType: "text/html",
      buffer: Buffer.from(text),
    });
  await choose("Something else");
  await restore.click();
  await expect(alertOn(page)).toHaveText(/not a cookbook/);
  await choose("x".repeat(4_000_001));
  expect(
    await file.evaluate((input: HTMLInputElement) => input.validationMessage),
  ).toBe("This file is too large.");

  await choose(downloaded);
  await restore.click();
  await expect(page.getByText("Recipes added: 1.")).toBeVisible();
  await restore.click();
  await expect(page.getByText("Already here: 1.")).toBeVisible();
  await page.getByRole("link", { name: "Back to the cookbook" }).click();
  await page.getByRole("link", { name: "Test pea soup" }).click();
  await expect(page.getByText("salt pork")).toBeVisible();
});

test("the largest file allowed gets through", async () => {
  await page.goto("/");
  await chooseFromMenu(page, "Download or restore");
  await page.getByLabel("The downloaded file").setInputFiles({
    name: "cookbook.html",
    mimeType: "text/html",
    buffer: Buffer.from(downloaded.padEnd(4_000_000)),
  });
  await page.getByRole("button", { name: "Restore from this file" }).click();
  await expect(page.getByText("Already here: 1.")).toBeVisible();
});

test("a large cookbook comes in parts (BOOK-8)", async ({ browser }) => {
  const page = await openAsNewPerson(browser, "Test Collector");
  watchForProblems(page, problems);
  // Only the data, so that it is small enough to restore. Its download has the
  // page as well.
  const recipes = Array.from({ length: 130 }, (_, i) => ({
    name: `Test long story ${i}`,
    comment: { text: "x".repeat(20_000) },
  }));
  const data = JSON.stringify({ "@graph": recipes });
  await chooseFromMenu(page, "Download or restore");
  await page.getByLabel("The downloaded file").setInputFiles({
    name: "cookbook.html",
    mimeType: "text/html",
    buffer: Buffer.from(
      `<script type="application/ld+json" id="smorgasbook-1">${data}</script>`,
    ),
  });
  await page.getByRole("button", { name: "Restore from this file" }).click();
  await expect(page.getByText("Recipes added: 130.")).toBeVisible();

  // The other links to a download lead here.
  await page.goto("/account");
  await page.getByText("Delete my account").click();
  await page.getByRole("link", { name: /Download your cookbook/ }).click();
  await expect(page.getByText("comes in 2 parts")).toBeVisible();
  await expectGoodPage(page, "Download or restore");
  const titles = new Set<string>();
  for (const number of [1, 2]) {
    const download = page.waitForEvent("download");
    await page
      .getByRole("link", { name: `Download part ${number}`, exact: true })
      .click();
    expect((await download).suggestedFilename()).toMatch(
      new RegExp(`^My-cookbook-part-${number}-of-2-.*\\.html$`),
    );
    const text = readFileSync(await (await download).path(), "utf8");
    for (const [title] of text.matchAll(/Test long story \d+/g)) {
      titles.add(title);
    }
  }
  expect(titles.size).toBe(130);
  await page.context().close();
});

test("a download is offered before anything is deleted for good (FAM-6)", async () => {
  await page.getByRole("link", { name: "Families" }).click();
  await page.getByRole("link", { name: "The Test Keepers" }).click();
  await chooseFromMenu(page, "Who is in this family");
  await page.getByText("Delete this family").click();
  await expectGoodPage(page, "The Test Keepers");
  const download = page.waitForEvent("download");
  await page.getByRole("link", { name: "Download the cookbook" }).click();
  expect((await download).suggestedFilename()).toMatch(/^The-Test-Keepers-/);

  await page.goto("/account");
  await page.getByText("Delete my account").click();
  await expectGoodPage(page, "Your account");
  const own = page.waitForEvent("download");
  await page.getByRole("link", { name: /Download your cookbook/ }).click();
  expect((await own).suggestedFilename()).toMatch(/^My-cookbook-/);
});

test("no page reported an error", () => {
  expect(problems).toEqual([]);
});
