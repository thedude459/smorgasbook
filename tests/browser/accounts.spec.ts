import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

// One story, because a site can be set up only once.
test.describe.configure({ mode: "serial" });

const host = { email: "host@example.com", password: "host password one" };
const guest = { email: "guest@example.com", password: "guest password one" };

let page: Page;
let guestPage: Page;
const problems: string[] = [];

test.beforeAll(async ({ browser }) => {
  page = await (await browser.newContext()).newPage();
  guestPage = await (await browser.newContext()).newPage();
  for (const each of [page, guestPage]) {
    // Also catches scripts and styles that the security policy blocks.
    each.on("pageerror", (error) => problems.push(error.message));
    each.on("console", (message) => {
      if (message.type() === "error") problems.push(message.text());
    });
  }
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
  await expectGoodPage(page, "Welcome, Test Host");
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

  await page.getByRole("link", { name: "People" }).click();
  await page.getByRole("button", { name: "Invite someone" }).click();
  const link = await page.getByLabel("Link to pass on").inputValue();
  await expectGoodPage(page, "People");

  await guestPage.goto(link);
  await expectGoodPage(guestPage, "You are invited to Smorgasbook");
  await fillAccount(guestPage, "Test Guest", guest);
  await guestPage.getByRole("button", { name: "Create your account" }).click();
  await expectGoodPage(guestPage, "Welcome, Test Guest");
});

test("only the host can open the list of people", async ({ browser }) => {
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
  await guestPage.getByRole("button", { name: "Sign out" }).click();
  await expectGoodPage(guestPage, "Smorgasbook");
  await signIn(guestPage, { ...guest, password: "wrong" });
  await expect(alertOn(guestPage)).toHaveText(/not right/);
  await signIn(guestPage, guest);
  await expectGoodPage(guestPage, "Welcome, Test Guest");

  const context = await browser.newContext({ javaScriptEnabled: false });
  const plain = await context.newPage();
  await plain.goto("/sign-in");
  await signIn(plain, { ...guest, password: "wrong" });
  await expect(alertOn(plain)).toHaveText(/not right/);
  await signIn(plain, guest);
  await expect(heading(plain)).toHaveText("Welcome, Test Guest");
  await context.close();
});

test("someone changes their password (ACC-7)", async () => {
  await guestPage.getByRole("link", { name: "Your account" }).click();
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
  await page.getByRole("button", { name: "Make a link" }).click();
  const link = await page.getByLabel("Link to pass on").inputValue();
  await expectGoodPage(page, "People");

  await guestPage.goto(link);
  await expectGoodPage(guestPage, "Choose a new password");
  guest.password = "guest password three";
  await guestPage.getByLabel("New password").fill(guest.password);
  await guestPage.getByRole("button", { name: "Save and sign in" }).click();
  await expect(heading(guestPage)).toHaveText("Welcome, Test Guest");
  await guestPage.goto(link);
  await expectGoodPage(guestPage, "This link no longer works");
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
  await page.getByRole("button", { name: "Invite someone" }).click();
  await guestPage.goto(await page.getByLabel("Link to pass on").inputValue());
  await fillAccount(guestPage, "Test Guest", guest);
  await guestPage.getByRole("button", { name: "Create your account" }).click();
  await expect(heading(guestPage)).toHaveText("Welcome, Test Guest");

  await page.reload();
  await page.getByText("Remove Test Guest").click();
  await page.getByRole("button", { name: "Remove for good" }).click();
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
  // The browser reports the 404 itself as an error.
  problems.splice(
    0,
    problems.length,
    ...problems.filter((each) => !each.includes("404")),
  );
  await expectGoodPage(page, "There is nothing here");
});

test("no page reported an error", () => {
  expect(problems).toEqual([]);
});

function heading(on: Page) {
  return on.getByRole("heading", { level: 1 });
}

/** Next.js has an empty alert of its own, which announces new pages. */
function alertOn(on: Page) {
  return on.locator("p[role=alert]");
}

/** Checks the heading, accessibility in both colour schemes, and width. */
async function expectGoodPage(on: Page, title: string): Promise<void> {
  await expect(heading(on)).toHaveText(title);
  for (const colorScheme of ["light", "dark"] as const) {
    await on.emulateMedia({ colorScheme });
    const { violations } = await new AxeBuilder({ page: on })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "best-practice"])
      .analyze();
    expect(violations).toEqual([]);
  }
  const overflow = await on.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
}

async function fillAccount(
  on: Page,
  name: string,
  { email, password }: { email: string; password: string },
): Promise<void> {
  await on.getByLabel("Your name").fill(name);
  await on.getByLabel("Email address").fill(email);
  await on.getByLabel("Choose a password").fill(password);
}

async function signIn(
  on: Page,
  { email, password }: { email: string; password: string },
): Promise<void> {
  await on.getByLabel("Email address").fill(email);
  await on.getByLabel("Password").fill(password);
  await on.getByRole("button", { name: "Sign in" }).click();
}
