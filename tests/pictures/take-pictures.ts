import { expect, test, type Page } from "@playwright/test";
import { fillAccount, heading } from "../browser/helpers";

const sample = "website/public/sample-cookbook.html";
const card = "tests/pictures/card.jpg";

/** Takes a picture of what is in sight, for the website to show. */
async function take(page: Page, name: string): Promise<void> {
  // Whatever it rests on would look chosen.
  await page.mouse.move(0, 0);
  await page.evaluate(async () => {
    (document.activeElement as HTMLElement | null)?.blur();
    await document.fonts.ready;
  });
  await page.screenshot({
    path: `website/src/assets/${name}.png`,
    animations: "disabled",
  });
}

test("take the pictures", async ({ page, browser }) => {
  await page.goto("/setup");
  await page.getByLabel("Setup code").fill("only-for-browser-tests");
  const alex = { email: "alex@example.com", password: "made up password" };
  await fillAccount(page, "Alex", alex);
  await page.getByRole("button", { name: "Create your account" }).click();
  await expect(heading(page)).toHaveText("My cookbook");
  await take(page, "start");

  await page.goto("/families");
  await page.getByLabel("Name of the family").fill("The Sample family");
  await page.getByRole("button", { name: "Start a family" }).click();
  await page.getByRole("link", { name: "Open the cookbook" }).click();
  // The page of the family has the same heading.
  await expect(page.getByRole("link", { name: "Add a recipe" })).toBeVisible();
  const cookbook = page.url();
  await page.goto(`${cookbook}/backup`);
  await page.getByLabel("The downloaded file").setInputFiles(sample);
  await page.getByRole("button", { name: "Restore from this file" }).click();
  await expect(page.getByText("Recipes added: 6.")).toBeVisible();
  await page.goto(cookbook);
  const phone = page.viewportSize()!;
  await page.setViewportSize({ width: 640, height: 640 });
  await take(page, "cookbook");
  await page.setViewportSize(phone);

  await page.getByRole("link", { name: /Cardamom buns/ }).click();
  await expect(heading(page)).toHaveText("Cardamom buns");
  const recipe = page.url();
  await take(page, "recipe");

  await page.goto(`${cookbook}/new`);
  await page.getByLabel("What is it called?").fill("Rhubarb crumble");
  await page.getByLabel("Whose recipe is it?").fill("Nana Kay");
  const story =
    "The first thing out of the garden every spring. We fought over the corners.";
  await page.getByLabel("What is the story?").fill(story);
  await take(page, "write");

  await page.goto(`${cookbook}/import`);
  await page.getByLabel("Take or choose photos or PDFs").setInputFiles(card);
  await expect(page.getByRole("img", { name: "Photo 1" })).toBeVisible();
  await take(page, "old-card");
  await page.getByRole("button", { name: "Read it" }).click();
  await expect(heading(page)).toHaveText("Is this what the card says?");
  const original = page.getByRole("img", { name: /^Original/ });
  await expect(original).toHaveJSProperty("complete", true);
  const strips = page.getByRole("img", { name: "This part of the card" });
  await expect(strips).toHaveCount(2);
  await page.getByText("The original", { exact: true }).evaluate((above) => {
    above.scrollIntoView();
  });
  await take(page, "check-card");

  await page.goto(`${recipe}/sharing`);
  await page.getByRole("button", { name: "Make a link" }).click();
  const link = await page.getByLabel("Link to pass on").inputValue();
  await page.getByRole("link", { name: /QR code/ }).click();
  await expect(page.getByRole("button", { name: /Print/ })).toBeVisible();
  await take(page, "qr-code");
  const guest = await browser.newPage();
  await guest.goto(link);
  await expect(heading(guest)).toHaveText("Cardamom buns");
  await take(guest, "guest");
});
