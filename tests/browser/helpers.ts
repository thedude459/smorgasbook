import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";

export function heading(on: Page) {
  return on.getByRole("heading", { level: 1 });
}

/** Next.js has an empty alert of its own, which announces new pages. */
export function alertOn(on: Page) {
  return on.locator("p[role=alert]");
}

/** Checks the heading, accessibility in both colour schemes, and width. */
export async function expectGoodPage(on: Page, title: string): Promise<void> {
  await expect(heading(on)).toHaveText(title);
  // Next.js may send the title just after the page itself.
  await expect(on).toHaveTitle(/Smorgasbook/);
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

export async function signIn(
  on: Page,
  { email, password }: { email: string; password: string },
): Promise<void> {
  await on.getByLabel("Email address").fill(email);
  await on.getByLabel("Password").fill(password);
  await on.getByRole("button", { name: "Sign in" }).click();
}

/** Collects what goes wrong in the browser, blocked scripts included. */
export function watchForProblems(on: Page, problems: string[]): void {
  on.on("pageerror", (error) => problems.push(error.message));
  on.on("console", (message) => {
    if (message.type() !== "error") return;
    problems.push(`${message.text()} ${message.location().url}`);
  });
}

export async function fillAccount(
  on: Page,
  name: string,
  { email, password }: { email: string; password: string },
): Promise<void> {
  await on.getByLabel("Your name").fill(name);
  await on.getByLabel("Email address").fill(email);
  await on.getByLabel("Choose a password").fill(password);
}
