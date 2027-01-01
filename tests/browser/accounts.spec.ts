import { expect, test, type Page } from "@playwright/test";
import { codeAt } from "../../src/core/accounts/authenticator";
import {
  alertOn,
  expectGoodPage,
  fillAccount,
  heading,
  host,
  signIn,
  watchForProblems,
} from "./helpers";

// One story, because a site can be set up only once.
test.describe.configure({ mode: "serial" });

const guest = { email: "guest@example.com", password: "guest password one" };

let page: Page;
let guestPage: Page;
const problems: string[] = [];

test.beforeAll(async ({ browser }) => {
  page = await (await browser.newContext()).newPage();
  guestPage = await (await browser.newContext()).newPage();
  watchForProblems(page, problems);
  watchForProblems(guestPage, problems);
});

test.afterAll(async () => {
  await page.context().close();
  await guestPage.context().close();
});

test("the first visit leads to setting up the site (ACC-5)", async () => {
  await page.goto("/");
  await expectGoodPage(page, "Smorgasbook");
  await page.getByRole("link", { name: "Set it up" }).click();
  await expect(page).toHaveURL("/setup");
  await expectGoodPage(page, "Set up Smorgasbook");

  await page.getByLabel("Setup code").fill("not the right code");
  await fillAccount(page, "Test Host", host);
  await page.getByRole("button", { name: "Create your account" }).click();
  await expect(alertOn(page)).toHaveText(/setup code is not right/);
  await expect(page.getByLabel("Your name")).toHaveValue("Test Host");
  await expect(page.getByLabel(/password/)).toHaveValue(host.password);

  await page.getByLabel("Setup code").fill("only-for-browser-tests");
  await page.getByRole("button", { name: "Create your account" }).click();
  await expectGoodPage(page, "My cookbook");
  await page.goto("/setup");
  await expect(page).toHaveURL("/");

  await guestPage.goto("/sign-in");
  await expect(heading(guestPage)).toHaveText("Smorgasbook");
  await expect(guestPage.getByText("Is this site new?")).toHaveCount(0);
});

test("the session cannot be read by scripts", async () => {
  const [cookie] = await page.context().cookies();
  expect(cookie).toMatchObject({ httpOnly: true, sameSite: "Lax" });
});

test("an invited person creates an account (ACC-1)", async () => {
  await guestPage.goto("/join/made-up");
  await expectGoodPage(guestPage, "This invitation no longer works");

  await page.getByRole("link", { name: "Account" }).click();
  await page.getByRole("link", { name: "People on this site" }).click();
  await page.getByRole("button", { name: "Invite someone" }).click();
  const link = await page.getByLabel("Link to pass on").inputValue();
  await expectGoodPage(page, "People");

  await guestPage.goto(link);
  await expectGoodPage(guestPage, "There is a place for you");
  await fillAccount(guestPage, "Test Guest", guest);
  await guestPage.getByRole("button", { name: "Create your account" }).click();
  await expectGoodPage(guestPage, "My cookbook");
});

test("only the host sees which version runs", async () => {
  // Tabs of their own, so that the other tests stay where they were
  for (const [person, times] of [
    [page, 1],
    [guestPage, 0],
  ] as const) {
    const tab = await person.context().newPage();
    await tab.goto("/account");
    await expect(heading(tab)).toHaveText("Your account");
    await expect(tab.getByText(/^Smorgasbook \d+\.\d+\.\d+ beta/)).toHaveCount(
      times,
    );
    await tab.close();
  }
});

test("only the host can open the list of people", async ({ browser }) => {
  await guestPage.getByRole("link", { name: "Account" }).click();
  await expectGoodPage(guestPage, "Your account");
  await expect(guestPage.getByRole("link", { name: "People" })).toHaveCount(0);
  expect((await guestPage.request.get("/people")).status()).toBe(404);

  const stranger = await (await browser.newContext()).newPage();
  for (const path of ["/", "/people", "/account"]) {
    await stranger.goto(path);
    await expect(stranger).toHaveURL("/sign-in");
  }
  await stranger.context().close();
});

test("someone signs out and in again, without scripts too (ACC-2)", async ({
  browser,
}) => {
  await guestPage
    .getByRole("button", { name: "Sign out", exact: true })
    .click();
  await expectGoodPage(guestPage, "Smorgasbook");
  await signIn(guestPage, { ...guest, password: "wrong" });
  await expect(alertOn(guestPage)).toHaveText(/not right/);
  await signIn(guestPage, guest);
  await expectGoodPage(guestPage, "My cookbook");

  const context = await browser.newContext({ javaScriptEnabled: false });
  const plain = await context.newPage();
  await plain.goto("/sign-in");
  await signIn(plain, { ...guest, password: "wrong" });
  await expect(alertOn(plain)).toHaveText(/not right/);
  await signIn(plain, guest);
  await expect(heading(plain)).toHaveText("My cookbook");
  await context.close();
});

test("signing in again ends the session this browser had", async ({
  browser,
}) => {
  const context = await browser.newContext();
  const [first, second] = [await context.newPage(), await context.newPage()];
  await first.goto("/sign-in");
  await second.goto("/sign-in");
  await signIn(first, guest);
  await expect(heading(first)).toHaveText("My cookbook");
  const thief = await browser.newContext({
    storageState: await context.storageState(),
  });
  const thiefPage = await thief.newPage();
  await thiefPage.goto("/account");
  await expect(thiefPage).toHaveURL("/account");

  await signIn(second, guest);
  await expect(heading(second)).toHaveText("My cookbook");
  await thiefPage.reload();
  await expect(thiefPage).toHaveURL("/sign-in");
  await thief.close();
  await context.close();
});

test("someone signs out their other devices (ACC-8)", async ({ browser }) => {
  const lost = await (await browser.newContext()).newPage();
  await lost.goto("/sign-in");
  await signIn(lost, guest);
  await expect(heading(lost)).toHaveText("My cookbook");

  await guestPage.goto("/account");
  await guestPage
    .getByRole("button", { name: "Sign out my other devices" })
    .click();
  await expect(guestPage.getByText("other devices are signed")).toBeVisible();
  await guestPage.reload();
  await expect(heading(guestPage)).toHaveText("Your account");
  await lost.goto("/account");
  await expect(lost).toHaveURL("/sign-in");
  await lost.context().close();
});

test("someone changes their password (ACC-7)", async () => {
  await guestPage.getByRole("link", { name: "Account" }).click();
  await expectGoodPage(guestPage, "Your account");
  await guestPage.getByLabel("Current password").fill(guest.password);
  guest.password = "guest password two";
  await guestPage.getByLabel("New password").fill(guest.password);
  await guestPage.getByRole("button", { name: "Change password" }).click();
  await expect(guestPage.getByText("Your password is changed")).toBeVisible();
  await guestPage.reload();
  await expect(heading(guestPage)).toHaveText("Your account");
});

test("the host helps with a forgotten password (ACC-4)", async () => {
  await page.reload();
  await page.getByText("Help Test Guest").click();
  const help = page.getByRole("group").filter({ hasText: "Make a link" });
  await help.getByLabel("Your own password").fill("not the password");
  await help.getByRole("button", { name: "Make a link" }).click();
  await expect(alertOn(page)).toHaveText(/password is not right/);
  await help.getByLabel("Your own password").fill(host.password);
  await help.getByRole("button", { name: "Make a link" }).click();
  const link = await page.getByLabel("Link to pass on").inputValue();
  await expectGoodPage(page, "People");

  await guestPage.goto(link);
  await expectGoodPage(guestPage, "Choose a new password");
  guest.password = "guest password three";
  await guestPage.getByLabel("New password").fill(guest.password);
  await guestPage.getByRole("button", { name: "Save and sign in" }).click();
  await expect(heading(guestPage)).toHaveText("My cookbook");
  await guestPage.goto(link);
  await expectGoodPage(guestPage, "This link no longer works");
});

test("the host turns on codes from an app, and off again (ACC-10)", async ({
  browser,
}) => {
  const codeIn = (steps: number) =>
    codeAt(key, Math.floor(Date.now() / 30_000) + steps);
  await page.goto("/account");
  await page.getByRole("link", { name: "Turn on codes" }).click();
  await expectGoodPage(page, "Codes from an app");
  await expect(page.getByRole("img", { name: /QR code/ })).toBeVisible();
  const backupCode = (await page.getByRole("listitem").allTextContents()).find(
    (text) => /^[a-z2-7]{5}-[a-z2-7]{5}$/.test(text),
  )!;
  const key = await page.locator("input[name=key]").inputValue();

  await page.getByLabel("Your password").fill(host.password);
  await page.getByLabel(/^Code/).fill("not it");
  await page.getByRole("button", { name: "Turn on codes" }).click();
  await expect(alertOn(page)).toHaveText(/does not match/);
  // What the app has must still be right after a mistake.
  await expect(page.locator("input[name=key]")).toHaveValue(key);
  await page.getByLabel(/^Code/).fill(codeIn(0));
  await page.getByRole("button", { name: "Turn on codes" }).click();
  await expect(page.getByText("You have 10 of 10 backup codes")).toBeVisible();
  // The page said that the codes are not shown again.
  await page.goBack();
  await expect(
    page.getByRole("button", { name: "Turn off codes" }),
  ).toBeVisible();
  await expect(page.getByText(backupCode)).toHaveCount(0);
  await page.goto("/account");

  const phone = await (await browser.newContext()).newPage();
  await phone.goto("/sign-in");
  await signIn(phone, host);
  const code = phone.getByLabel(/^Code/);
  await expect(code).toBeFocused();
  await expectGoodPage(phone, "Smorgasbook");
  await code.fill("000000");
  await phone.getByRole("button", { name: "Sign in" }).click();
  await expect(alertOn(phone)).toHaveText(/code is not right/);
  await code.fill(codeIn(1));
  await phone.getByRole("button", { name: "Sign in" }).click();
  await expect(heading(phone)).toHaveText("My cookbook");
  await phone.context().close();

  await page.getByRole("link", { name: "Turn codes off" }).click();
  await expectGoodPage(page, "Codes from an app");
  await page.getByLabel("Your password").fill(host.password);
  await page.getByLabel(/^Code/).fill(backupCode);
  await page.getByRole("button", { name: "Turn off codes" }).click();
  await expect(page.getByRole("link", { name: "Turn on codes" })).toBeVisible();
});

test("someone deletes their account (ACC-6)", async () => {
  await guestPage.goto("/account");
  await guestPage.getByText("Delete my account").click();
  await expectGoodPage(guestPage, "Your account");
  const form = guestPage.getByRole("group").filter({ hasText: "for good" });
  await form.getByLabel("Password").fill(guest.password);
  await form.getByRole("button", { name: "Delete for good" }).click();
  await expect(guestPage).toHaveURL("/sign-in");
  await signIn(guestPage, guest);
  await expect(alertOn(guestPage)).toHaveText(/not right/);
  await page.reload();
  await expect(page.getByText("Test Guest")).toHaveCount(0);
});

test("the host removes an account, which ends access at once (ACC-6)", async () => {
  await page.goto("/people");
  await page.getByRole("button", { name: "Invite someone" }).click();
  await guestPage.goto(await page.getByLabel("Link to pass on").inputValue());
  await fillAccount(guestPage, "Test Guest", guest);
  await guestPage.getByRole("button", { name: "Create your account" }).click();
  await expect(heading(guestPage)).toHaveText("My cookbook");

  await page.reload();
  await page.getByText("Remove Test Guest").click();
  const removal = page.getByRole("group").filter({ hasText: "for good" });
  await removal.getByLabel("Your own password").fill(host.password);
  await removal.getByRole("button", { name: "Remove for good" }).click();
  await expect(page.getByText("Test Guest")).toHaveCount(0);
  await guestPage.goto("/account");
  await expect(guestPage).toHaveURL("/sign-in");
});

test("guessing is stopped for a while (ACC-3)", async () => {
  const wrong = { email: "someone@example.com", password: "wrong" };
  for (let i = 0; i < 10; i++) {
    await signIn(guestPage, wrong);
    await expect(alertOn(guestPage)).toHaveText(/not right/);
    // So that the next round cannot see this round's message.
    await guestPage.reload();
  }
  await signIn(guestPage, wrong);
  await expect(alertOn(guestPage)).toHaveText(/wait 15 minutes/);
});

test("a wrong address has a page of its own", async () => {
  const response = await page.goto("/nothing-here");
  expect(response?.status()).toBe(404);
  // The browser reports the missing page itself as an error.
  problems.splice(
    0,
    problems.length,
    ...problems.filter((each) => !each.endsWith("/nothing-here")),
  );
  await expectGoodPage(page, "There is nothing here");
});

test("no page reported an error", () => {
  expect(problems).toEqual([]);
});
