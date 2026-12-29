import { expect, test, type Page } from "@playwright/test";
import {
  alertOn,
  chooseFromMenu,
  expectGoodPage,
  heading,
  openAsNewPerson,
  watchForProblems,
} from "./helpers";

/** Draws a picture as large as a phone's, and gives it as a file. */
async function drawCard(page: Page) {
  const base64 = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 3000;
    canvas.height = 4000;
    const context = canvas.getContext("2d")!;
    context.font = "200px serif";
    context.fillText("Test plum cake", 200, 600);
    return canvas.toDataURL("image/png").split(",")[1]!;
  });
  const buffer = Buffer.from(base64, "base64");
  return { name: "card.png", mimeType: "image/png", buffer };
}

const pdf = {
  name: "card.pdf",
  mimeType: "application/pdf",
  buffer: Buffer.from("%PDF-1.7 made up"),
};

test("the original stays with a recipe (BOOK-6, IMP-9), and guests see it only if allowed (SHR-8)", async ({
  browser,
}) => {
  const problems: string[] = [];
  const page = await openAsNewPerson(browser, "Test Scanner");
  watchForProblems(page, problems);
  await page.getByRole("link", { name: "Write a recipe" }).click();
  await page.getByLabel("Title").fill("Test plum cake");
  await page.getByRole("button", { name: "Save recipe" }).click();
  await expect(heading(page)).toHaveText("Test plum cake");
  const recipe = page.url();

  await chooseFromMenu(page, "Add the original");
  await expect(heading(page)).toHaveText("The original");
  const files = page.getByLabel("Photos or a PDF");
  const add = page.getByRole("button", { name: "Add", exact: true });
  await files.setInputFiles([await drawCard(page), pdf]);
  await add.click();
  await expect(page.getByRole("status")).toHaveText("Added: 2.");

  // Made smaller, and turned into a JPEG
  const picture = page.getByRole("img", { name: "Scan 1" });
  await expect(picture).toHaveJSProperty("naturalHeight", 2576);
  await expect(picture).toHaveJSProperty("naturalWidth", 1932);
  await expectGoodPage(page, "The original");

  await files.setInputFiles({
    name: "notes.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("not a picture"),
  });
  await add.click();
  await expect(alertOn(page)).toHaveText(/notes\.txt: .*cannot be opened/);

  // Beside the form, to type it in
  await page.getByRole("link", { name: "Write the recipe beside it" }).click();
  const original = page.getByRole("img", { name: "Original, 1 of 2" });
  await expect(original).toHaveJSProperty("naturalHeight", 2576);
  await expectGoodPage(page, "Edit recipe");

  await page.goto(recipe);
  await expect(original).toHaveJSProperty("naturalHeight", 2576);
  await expectGoodPage(page, "Test plum cake");
  const address = (await original.getAttribute("src"))!;
  const file = await page.request.get(address);
  expect(file.headers()).toMatchObject({
    "cache-control": "private, no-cache",
    "content-disposition": "inline",
    "content-type": "image/jpeg",
    "x-content-type-options": "nosniff",
  });
  const again = await page.request.get(address, {
    headers: { "If-None-Match": file.headers()["etag"]! },
  });
  expect(again.status()).toBe(304);
  const link = page.getByRole("link", { name: "Download the PDF" });
  const download = await page.request.get((await link.getAttribute("href"))!);
  expect(await download.body()).toEqual(pdf.buffer);
  expect(download.headers()["content-disposition"]).toMatch(/^attachment/);

  // A guest does not see it, until someone allows it.
  await page.getByRole("link", { name: "Share", exact: true }).click();
  await page.getByRole("button", { name: "Make a link" }).click();
  const shared = await page.getByLabel("Link to pass on").inputValue();
  const guest = await (await browser.newContext()).newPage();
  watchForProblems(guest, problems);
  await guest.goto(shared);
  await expect(heading(guest)).toHaveText("Test plum cake");
  await expect(guest.getByRole("img")).toHaveCount(0);
  const scanId = address.split("/").at(-1)!;
  const recipeId = recipe.split("/").at(-1)!;
  const direct = `${shared}/recipes/${recipeId}/scans/${scanId}`;
  expect(await guest.content()).not.toContain(scanId);
  expect((await guest.request.get(direct)).status()).toBe(404);

  await page.getByRole("button", { name: "Show the originals too" }).click();
  const hide = page.getByRole("button", { name: "Hide the originals" });
  await expect(hide).toBeVisible();
  await expectGoodPage(page, "Share by link");
  await guest.reload();
  await expect(
    guest.getByRole("img", { name: "Original, 1 of 2" }),
  ).toHaveJSProperty("naturalHeight", 2576);
  await expectGoodPage(guest, "Test plum cake");
  // Next.js offers smaller copies of pictures, which would outlive the link.
  expect((await guest.request.get(direct)).status()).toBe(200);
  const inside = encodeURIComponent(new URL(direct).pathname);
  const copy = await guest.request.get(`/_next/image?url=${inside}&w=640&q=75`);
  expect(copy.status()).toBeGreaterThanOrEqual(400);
  await hide.click();
  await expect(
    page.getByRole("button", { name: "Show the originals too" }),
  ).toBeVisible();
  expect((await guest.request.get(direct)).status()).toBe(404);

  // Removed, it is gone at once.
  await page.goto(`${recipe}/scans`);
  await page.getByText("Remove scan 1").click();
  await page.getByRole("button", { name: "Remove this scan" }).click();
  await expect(page.getByRole("img")).toHaveCount(0);
  expect((await page.request.get(address)).status()).toBe(404);

  expect(problems).toEqual([]);
  await guest.context().close();
  await page.context().close();
});
