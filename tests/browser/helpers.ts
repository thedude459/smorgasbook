import { randomUUID } from "node:crypto";
import { globSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import {
  expect,
  type Browser,
  type Locator,
  type Page,
} from "@playwright/test";

export const host = {
  email: "host@example.com",
  password: "host password one",
};

export function heading(on: Page) {
  return on.getByRole("heading", { level: 1 });
}

/** One row of the ingredients or steps, such as "Ingredient 1". */
export function row(page: Page, name: string) {
  return page.getByRole("textbox", { name, exact: true });
}

/** Draws a picture as large as a phone's, and gives it as a file. */
export async function drawCard(on: Page) {
  const base64 = await on.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 3000;
    canvas.height = 4000;
    const context = canvas.getContext("2d")!;
    context.fillStyle = "#fdf3dc";
    context.fillRect(0, 0, 3000, 4000);
    context.fillStyle = "#234";
    context.font = "200px serif";
    context.fillText("3 c. flour", 200, 600);
    context.fillText("1 T. cardamom", 200, 1000);
    return canvas.toDataURL("image/png").split(",")[1]!;
  });
  const buffer = Buffer.from(base64, "base64");
  return { name: "card.png", mimeType: "image/png", buffer };
}

/** Writes a PDF with a page for each text, in letters it does not carry. */
export function makePdf(...texts: string[]) {
  const kids = texts.map((_, index) => `${4 + index * 2} 0 R`).join(" ");
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    `<< /Type /Pages /Kids [${kids}] /Count ${texts.length} >>`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    ...texts.flatMap((text, index) => {
      const drawing = `BT /F1 48 Tf 60 600 Td (${text}) Tj ET`;
      return [
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 600 800] /Resources << /Font << /F1 3 0 R >> >> /Contents ${5 + index * 2} 0 R >>`,
        `<< /Length ${drawing.length} >>\nstream\n${drawing}\nendstream`,
      ];
    }),
  ];
  const parts = objects.map((text, i) => `${i + 1} 0 obj\n${text}\nendobj\n`);
  const trailer = `trailer\n<< /Root 1 0 R /Size ${objects.length + 1} >>\n%%EOF`;
  const buffer = Buffer.from(`%PDF-1.7\n${parts.join("")}${trailer}`);
  return { name: "recipes.pdf", mimeType: "application/pdf", buffer };
}

/** Tells how much of a picture is dark, to know that something is on it. */
export async function countDarkDots(picture: Locator): Promise<number> {
  return picture.evaluate((image: HTMLImageElement | HTMLCanvasElement) => {
    const canvas = document.createElement("canvas");
    canvas.width = 200;
    canvas.height = 200;
    const context = canvas.getContext("2d")!;
    context.drawImage(image, 0, 0, 200, 200);
    const { data } = context.getImageData(0, 0, 200, 200);
    return data.filter((value, i) => i % 4 === 0 && value < 128).length;
  });
}

/** Opens the "⋯" menu at the top of a page, and follows one of its links. */
export async function chooseFromMenu(on: Page, name: string): Promise<void> {
  await on.getByRole("button", { name: "More", exact: true }).click();
  await on.getByRole("link", { name }).click();
}

/** Next.js has an empty alert of its own, which announces new pages. */
export function alertOn(on: Page) {
  return on.locator("p[role=alert]");
}

/**
 * Checks the heading, accessibility in both colour schemes, and that nothing
 * sticks out on a phone or a computer (QUA-1, QUA-2).
 */
export async function expectGoodPage(on: Page, title: string): Promise<void> {
  await expect(heading(on)).toHaveText(title);
  // Next.js may send the title just after the page itself.
  await expect(on).toHaveTitle(/Smorgasbook/);
  await expectMenuOnOneLine(on);
  await expectAccessible(on);
}

/** Signed-in people have a menu, which would wrap without sticking out. */
async function expectMenuOnOneLine(on: Page): Promise<void> {
  const links = on.getByRole("navigation", { name: "Main" }).getByRole("link");
  const middles = await links.evaluateAll((all) =>
    all.map((link) => {
      const { top, bottom } = link.getBoundingClientRect();
      return Math.round((top + bottom) / 2);
    }),
  );
  expect(new Set(middles).size).toBeLessThanOrEqual(1);
}

/** The part of `expectGoodPage` that also holds for a downloaded page. */
export async function expectAccessible(on: Page): Promise<void> {
  for (const colorScheme of ["light", "dark"] as const) {
    await on.emulateMedia({ colorScheme });
    const { violations } = await new AxeBuilder({ page: on })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "best-practice"])
      .analyze();
    expect(violations).toEqual([]);
  }
  const phone = on.viewportSize()!;
  for (const size of [{ width: 1280, height: 800 }, phone]) {
    await on.setViewportSize(size);
    const overflow = await on.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  }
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

/** Opens the site in a browser of their own, as the host. */
async function openAsHost(browser: Browser): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  await page.goto("/");
  await signIn(page, host);
  await expect(heading(page)).toHaveText("My cookbook");
  return page;
}

/** Invites someone new, and opens the site as them. */
export async function openAsNewPerson(
  browser: Browser,
  name: string,
): Promise<Page> {
  const hostPage = await openAsHost(browser);
  await hostPage.goto("/people");
  await hostPage.getByRole("button", { name: "Invite someone" }).click();
  const link = await hostPage.getByLabel("Link to pass on").inputValue();
  await hostPage.context().close();

  const page = await (await browser.newContext()).newPage();
  await page.goto(link);
  // Two stories may pick the same name.
  const email = `${randomUUID()}@example.com`;
  await fillAccount(page, name, { email, password: `${name} password` });
  await page.getByRole("button", { name: "Create your account" }).click();
  await expect(heading(page)).toHaveText("My cookbook");
  return page;
}

/** @returns every page and route, such as `/families/[familyId]` */
export function findPaths(): string[] {
  // Found by itself, so that a new one cannot be forgotten.
  return globSync("src/app/**/{page.tsx,route.ts}")
    .map((file) => file.replace(/^src\/app/, "").replace(/\/[^/]+$/, "") || "/")
    .sort();
}
