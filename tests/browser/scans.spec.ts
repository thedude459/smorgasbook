import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { expect, test, type Page } from "@playwright/test";
import { Uint8ArrayReader, Uint8ArrayWriter, ZipReader } from "@zip.js/zip.js";
import {
  alertOn,
  chooseFromMenu,
  countDarkDots,
  drawCard,
  expectAccessible,
  expectGoodPage,
  heading,
  makePdf,
  openAsNewPerson,
  watchForProblems,
} from "./helpers";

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
  await page.getByRole("link", { name: "Add a recipe" }).click();
  await page.getByLabel("What is it called?").fill("Test plum cake");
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

test("a PDF is kept as it is, and shows its pages (BOOK-6)", async ({
  browser,
}) => {
  const page = await openAsNewPerson(browser, "Test Printer");
  await page.getByRole("link", { name: "Add a recipe" }).click();
  await page.getByLabel("What is it called?").fill("Test plum cake");
  await page.getByRole("button", { name: "Save recipe" }).click();
  await chooseFromMenu(page, "Add the original");
  const file = makePdf("3 c. flour", "Bake till golden");
  await page.getByLabel("Photos or a PDF").setInputFiles(file);
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByRole("status")).toHaveText("Added: 3.");
  const link = page.getByRole("link", { name: "Scan 1, a PDF" });
  const kept = await page.request.get((await link.getAttribute("href"))!);
  expect(await kept.body()).toEqual(file.buffer);
  for (const name of ["Scan 2", "Scan 3"]) {
    const picture = page.getByRole("img", { name });
    await picture.scrollIntoViewIfNeeded();
    await expect(picture).toHaveJSProperty("naturalHeight", 2576);
    expect(await countDarkDots(picture)).toBeGreaterThan(20);
  }
  await page.context().close();
});

test("a download has the scans, and restores them (BOOK-8, BOOK-9)", async ({
  browser,
}, testInfo) => {
  const problems: string[] = [];
  const page = await openAsNewPerson(browser, "Test Packer");
  watchForProblems(page, problems);
  await page.getByRole("link", { name: "Add a recipe" }).click();
  await page.getByLabel("What is it called?").fill("Test pea soup");
  await page.getByRole("button", { name: "Save recipe" }).click();
  await chooseFromMenu(page, "Add the original");
  await page
    .getByLabel("Photos or a PDF")
    .setInputFiles([await drawCard(page), pdf]);
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByRole("status")).toHaveText("Added: 2.");
  await page.getByRole("link", { name: "Back to the recipe" }).click();
  await addPhoto(page, "Test pea soup");

  await page.goto("/");
  await chooseFromMenu(page, "Download or restore");
  const link = page.getByRole("link", { name: "Download the cookbook" });
  const download = page.waitForEvent("download");
  await link.click();
  expect((await download).suggestedFilename()).toMatch(/^My-cookbook-.*\.zip$/);
  const zip = await (await download).path();

  // Unpacked, it shows the photo without the app and the internet.
  const files = await unpack(zip);
  const names = [...files.keys()];
  expect(names).toEqual([
    expect.stringMatching(/^My-cookbook-.*\.html$/),
    "photos/recipe-1.jpg",
    "scans/recipe-1-1.jpg",
    "scans/recipe-1-2.pdf",
  ]);
  expect(files.get(names[3]!)).toEqual(pdf.buffer);
  const folder = testInfo.outputPath("unpacked");
  mkdirSync(join(folder, "scans"), { recursive: true });
  mkdirSync(join(folder, "photos"));
  for (const [name, content] of files) {
    writeFileSync(join(folder, name), content);
  }
  const alone = await (await browser.newContext({ offline: true })).newPage();
  await alone.goto(pathToFileURL(join(folder, names[0]!)).href);
  for (const [name, height] of [
    ["The dish", 1600],
    ["Original, 1 of 2", 2576],
  ] as const) {
    await expect(alone.getByRole("img", { name })).toHaveJSProperty(
      "naturalHeight",
      height,
    );
  }
  // The font for its titles is inside it.
  const hasFont = () =>
    [...document.fonts].map(({ family, status }) => `${family} ${status}`);
  await expect
    .poll(() => alone.evaluate(hasFont))
    .toEqual(["Caprasimo loaded"]);
  await expectAccessible(alone);
  await alone.context().close();

  // Into another cookbook
  await page.goto("/families");
  await page.getByLabel("Name of the family").fill("The Test Packers");
  await page.getByRole("button", { name: "Start a family" }).click();
  await page.getByRole("link", { name: "Open the cookbook" }).click();
  await chooseFromMenu(page, "Download or restore");
  const file = page.getByLabel("The downloaded file");
  const restore = page.getByRole("button", { name: "Restore from this file" });
  const choose = (name: string, buffer: Buffer) =>
    file.setInputFiles({ name, mimeType: "application/zip", buffer });

  await choose("other.zip", Buffer.from("PK something else"));
  await restore.click();
  await expect(alertOn(page)).toHaveText(/not a cookbook/);

  await choose("cookbook.html", files.get(names[0]!)!);
  await restore.click();
  await expect(
    page.getByText(/photos and PDFs are not in this file/),
  ).toBeVisible();

  await choose("cookbook.zip", readFileSync(zip));
  await restore.click();
  await expect(
    page.getByText("Already here: 1. Photos and PDFs restored: 3."),
  ).toBeVisible();
  // One scan is damaged, which does not keep the other out
  const broken = readFileSync(zip);
  broken[broken.indexOf(pdf.buffer) + 9]! ^= 1;
  await choose("broken.zip", broken);
  await restore.click();
  await expect(alertOn(page)).toHaveText(
    /only 2 of 3 photos and PDFs were restored/,
  );
  await choose("cookbook.zip", readFileSync(zip));
  // Again, which changes nothing
  await restore.click();
  await expect(restore).toHaveText("Restore from this file");
  await page.getByRole("link", { name: "Back to the cookbook" }).click();
  await page.getByRole("link", { name: "Test pea soup" }).click();
  const original = page.getByRole("img", { name: "Original, 1 of 2" });
  await expect(original).toHaveJSProperty("naturalHeight", 2576);
  await expect(page.getByText("Original, 2 of 2")).toBeVisible();

  expect(problems).toEqual([]);
  await page.context().close();
});

test("a photo of the dish shows on the recipe and in the cookbook, for guests too (BOOK-11)", async ({
  browser,
}) => {
  const problems: string[] = [];
  const page = await openAsNewPerson(browser, "Test Photographer");
  watchForProblems(page, problems);
  for (const title of ["Test plain bread", "Test plum cake"]) {
    await page.goto("/");
    await page.getByRole("link", { name: "Add a recipe" }).click();
    await page.getByLabel("What is it called?").fill(title);
    await page.getByRole("button", { name: "Save recipe" }).click();
    await expect(heading(page)).toHaveText(title);
  }
  const recipe = page.url();

  await chooseFromMenu(page, "Add a photo of the dish");
  await expectGoodPage(page, "Photo of the dish");
  await page.getByLabel("A photo").setInputFiles({
    name: "notes.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("not a picture"),
  });
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(alertOn(page)).toHaveText(/cannot be opened/);
  await page.goto(recipe);
  await addPhoto(page, "Test plum cake");
  const photo = page.getByRole("img", { name: "Photo of Test plum cake" });
  await expectGoodPage(page, "Test plum cake");
  const first = (await photo.getAttribute("src"))!;

  // In the cookbook, a small copy
  await page.getByRole("link", { name: "Back to the cookbook" }).click();
  const small = page.locator(".recipes img");
  await expect(small).toHaveCount(1);
  await expect(small).toHaveJSProperty("naturalHeight", 320);
  await expect(
    page.getByRole("link", { name: "Test plum cake" }),
  ).toBeVisible();
  await expectGoodPage(page, "My cookbook");

  // Guests see it, without being asked about originals.
  await page.goto(recipe);
  await page.getByRole("link", { name: "Share", exact: true }).click();
  await page.getByRole("button", { name: "Make a link" }).click();
  const shared = await page.getByLabel("Link to pass on").inputValue();
  const guest = await (await browser.newContext()).newPage();
  watchForProblems(guest, problems);
  await guest.goto(shared);
  const seen = guest.getByRole("img", { name: "Photo of Test plum cake" });
  await expect(seen).toHaveJSProperty("naturalHeight", 1600);
  await expectGoodPage(guest, "Test plum cake");
  const address = (await seen.getAttribute("src"))!;
  await page.getByRole("button", { name: "Turn off the link" }).click();
  await expect(page.getByRole("button", { name: "Make a link" })).toBeVisible();
  expect((await guest.request.get(address)).status()).toBe(404);

  // Another one takes its place, and then none.
  await page.goto(`${recipe}/photo`);
  await page.getByLabel("A photo").setInputFiles(await drawCard(page));
  await page.getByRole("button", { name: "Use this one instead" }).click();
  await expect(heading(page)).toHaveText("Test plum cake");
  await expect(photo).toBeVisible();
  expect(await photo.getAttribute("src")).not.toBe(first);
  expect((await page.request.get(first)).status()).toBe(404);
  await chooseFromMenu(page, "Change or remove the photo");
  await page.getByText("Remove the photo", { exact: true }).click();
  await page.getByRole("button", { name: "Remove this photo" }).click();
  await expect(heading(page)).toHaveText("Test plum cake");
  await expect(page.getByRole("img")).toHaveCount(0);

  expect(problems).toEqual([]);
  await guest.context().close();
  await page.context().close();
});

/** Goes from the page of a recipe to its photo, and back. */
async function addPhoto(page: Page, title: string): Promise<void> {
  await chooseFromMenu(page, "Add a photo of the dish");
  await page.getByLabel("A photo").setInputFiles(await drawCard(page));
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(heading(page)).toHaveText(title);
  await expect(
    page.getByRole("img", { name: `Photo of ${title}` }),
  ).toHaveJSProperty("naturalHeight", 1600);
}

/** Unpacks with the same library as the app, by its own way of reading. */
async function unpack(path: string): Promise<Map<string, Buffer>> {
  const zip = new ZipReader(new Uint8ArrayReader(readFileSync(path)));
  const files = new Map<string, Buffer>();
  for (const entry of await zip.getEntries()) {
    if (entry.directory) continue;
    const content = await entry.getData(new Uint8ArrayWriter());
    files.set(entry.filename, Buffer.from(content));
  }
  return files;
}
