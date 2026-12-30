import { expect, test, type Page } from "@playwright/test";
import {
  alertOn,
  chooseFromMenu,
  expectGoodPage,
  fillAccount,
  heading,
  host,
  signIn,
  watchForProblems,
} from "./helpers";

test.describe.configure({ mode: "serial" });

const cousin = { email: "cousin@example.com", password: "cousin password one" };

let page: Page;
let cousinPage: Page;
let cookbookPath: string;
const problems: string[] = [];

test.beforeAll(async ({ browser }) => {
  page = await (await browser.newContext()).newPage();
  cousinPage = await (await browser.newContext()).newPage();
  watchForProblems(page, problems);
  watchForProblems(cousinPage, problems);
});

test.afterAll(async () => {
  await page.context().close();
  await cousinPage.context().close();
});

test("someone starts a family and invites a new person (FAM-1, FAM-2)", async () => {
  await page.goto("/");
  await signIn(page, host);
  await expect(heading(page)).toHaveText("My cookbook");
  await page.getByRole("link", { name: "Families" }).click();
  await expectGoodPage(page, "Families");
  await page.getByLabel("Name of the family").fill("The Test Family");
  await page.getByRole("button", { name: "Start a family" }).click();
  await expectGoodPage(page, "The Test Family");
  await cousinPage.goto(await inviteLink());
  await expectGoodPage(cousinPage, "There is a place for you");
  await fillAccount(cousinPage, "Test Cousin", cousin);
  await cousinPage.getByRole("button", { name: "Create your account" }).click();
  await expectGoodPage(cousinPage, "Families");
});

test("everyone in it writes and edits its recipes (SHR-2)", async () => {
  await page.getByRole("link", { name: "Open the cookbook" }).click();
  await expectGoodPage(page, "The Test Family");
  cookbookPath = new URL(page.url()).pathname;
  await page.getByRole("link", { name: "My cookbook" }).click();
  await expectGoodPage(page, "My cookbook");
  await page.getByRole("link", { name: "The Test Family" }).click();
  await expect(heading(page)).toHaveText("The Test Family");
  await page.getByRole("link", { name: "Add a recipe" }).click();
  await expect(page.getByText("Everyone in the family can read")).toBeVisible();
  await page.getByLabel("What is it called?").fill("Test soda bread");
  await page.getByLabel("Whose recipe is it?").fill("Grandpa Test");
  await page.getByRole("button", { name: "Save recipe" }).click();
  await expect(page.getByText(/^Added by Test Host on .*\.$/)).toBeVisible();

  await cousinPage.getByRole("link", { name: "The Test Family" }).click();
  await cousinPage.getByRole("link", { name: /soda bread/ }).click();
  await cousinPage.getByRole("link", { name: "Edit", exact: true }).click();
  await cousinPage.getByText("More details").click();
  await cousinPage.getByLabel("Notes").fill("Best on the same day");
  await cousinPage.getByRole("button", { name: "Save changes" }).click();
  await expect(
    cousinPage.getByText(/Last changed by Test Cousin/),
  ).toBeVisible();
  await expectGoodPage(cousinPage, "Test soda bread");
});

test("someone copies a recipe to their own cookbook (SHR-4)", async () => {
  await chooseFromMenu(cousinPage, "Copy to another cookbook");
  await expectGoodPage(cousinPage, "Copy to another cookbook");
  await cousinPage.getByLabel("Copy it to").selectOption("My cookbook");
  await cousinPage.getByRole("button", { name: "Copy recipe" }).click();
  await expect(cousinPage).not.toHaveURL(new RegExp(cookbookPath));
  await expect(cousinPage.getByText("From Grandpa Test")).toBeVisible();
  await cousinPage.getByRole("link", { name: "Smorgasbook" }).click();
  await expect(heading(cousinPage)).toHaveText("My cookbook");
  await expect(
    cousinPage.getByRole("link", { name: /soda bread/ }),
  ).toBeVisible();
});

test("an owner removes someone, which ends access at once (FAM-4)", async () => {
  await page.goto(cookbookPath);
  await chooseFromMenu(page, "Who is in this family");
  await page.getByText("Remove Test Cousin").click();
  const reminder = page.getByRole("link", { name: "See what is shared" });
  await expect(reminder).toHaveCount(0);

  await page.goto(cookbookPath);
  await page.getByRole("link", { name: /soda bread/ }).click();
  await page.getByRole("link", { name: "Share", exact: true }).click();
  await page.getByRole("button", { name: "Make a link" }).click();
  await expect(page.getByLabel("Link to pass on")).toBeVisible();
  await page.goto(cookbookPath);
  await chooseFromMenu(page, "Who is in this family");
  await expect(reminder).toHaveCount(1);
  await page.getByText("Remove Test Cousin").click();
  await expect(reminder).toHaveCount(2);
  await expectGoodPage(page, "The Test Family");
  await page.getByRole("button", { name: "Remove", exact: true }).click();
  await expect(page.getByText("Test Cousin")).toHaveCount(0);
  // It stays for whoever was not here when someone left.
  await expect(reminder).toHaveCount(1);
  const response = await cousinPage.request.get(cookbookPath);
  expect(response.status()).toBe(404);
});

test("someone with an account joins, signing in on the way (FAM-2)", async () => {
  await cousinPage.getByRole("link", { name: "Account" }).click();
  await cousinPage
    .getByRole("button", { name: "Sign out", exact: true })
    .click();
  await expect(cousinPage).toHaveURL("/sign-in");
  await cousinPage.goto(await inviteLink());
  await cousinPage.getByRole("link", { name: "I have an account" }).click();
  await expect(cousinPage).toHaveURL(/sign-in/);
  await signIn(cousinPage, cousin);
  await expectGoodPage(cousinPage, "There is a place for you");
  await cousinPage.getByRole("button", { name: "Join this family" }).click();
  await cousinPage.getByRole("link", { name: "The Test Family" }).click();
  await expect(cousinPage).toHaveURL(cookbookPath);
});

test("the last owner hands over before leaving (FAM-5)", async () => {
  await page.reload();
  await page.getByText("Leave this family").click();
  await page.getByRole("button", { name: "Leave the family" }).click();
  await expect(alertOn(page)).toHaveText(/needs an owner/);
  await page.getByText("Make Test Cousin an owner").click();
  await page.getByRole("button", { name: "Make an owner" }).click();
  const reminder = page.getByRole("link", { name: "See what is shared" });
  // That part of the page is still open, and now takes the role away.
  await expect(page.getByText("an ordinary member")).toBeVisible();
  await expect(reminder).toHaveCount(2);
  await page.getByRole("button", { name: "Leave the family" }).click();
  await expect(page).toHaveURL("/families");
  await expect(page.getByText("You are not in a family yet")).toBeVisible();
});

test("an owner deletes the family (FAM-6)", async () => {
  await chooseFromMenu(cousinPage, "Who is in this family");
  await cousinPage.getByText("Delete this family").click();
  await expectGoodPage(cousinPage, "The Test Family");
  const name = cousinPage.getByLabel("To be sure");
  await name.fill("Something else");
  const button = cousinPage.getByRole("button", { name: "Delete for good" });
  await button.click();
  await expect(alertOn(cousinPage)).toHaveText(/nothing was deleted/);
  await name.fill("The Test Family");
  await button.click();
  await expect(cousinPage).toHaveURL("/families");
  expect((await cousinPage.request.get(cookbookPath)).status()).toBe(404);
  // The copy in their own cookbook is still there.
  await cousinPage.goto("/");
  await expect(
    cousinPage.getByRole("link", { name: /soda bread/ }),
  ).toBeVisible();
});

test("no page reported an error", () => {
  expect(problems).toEqual([]);
});

async function inviteLink(): Promise<string> {
  await page.getByRole("button", { name: "Invite someone" }).click();
  return page.getByLabel("Link to pass on").inputValue();
}
