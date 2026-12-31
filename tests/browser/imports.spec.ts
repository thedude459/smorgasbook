import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import {
  alertOn,
  countDarkDots,
  drawCard,
  expectGoodPage,
  heading,
  makePdf,
  openAsNewPerson,
  row,
  watchForProblems,
} from "./helpers";

/** A made-up card, in the way an iPhone keeps photos. */
const heic = "tests/browser/card.heic";

/** Opens the page to start from an old card, and chooses photos. */
async function choosePhotos(page: Page, count: number): Promise<void> {
  await page.goto("/");
  const add = page.getByRole("link", { name: "Add a recipe" });
  const first = page.getByRole("link", { name: /The one on an old card/ });
  await expect(add.or(first).first()).toBeVisible();
  if (await first.isVisible()) await first.click();
  else {
    await add.click();
    await page.getByRole("link", { name: /Take a photo of it/ }).click();
  }
  const card = await drawCard(page);
  const files = Array.from({ length: count }, () => card);
  await page.getByLabel("Take or choose photos or PDFs").setInputFiles(files);
  const last = page.getByRole("img", { name: `Photo ${count}` });
  await expect(last).toBeVisible();
}

test("a photo of a card becomes a recipe, once a person has checked it (IMP-1, IMP-6, IMP-7)", async ({
  browser,
}, { project }) => {
  test.skip(project.name.startsWith("postgres"), "It has no AI model.");
  const problems: string[] = [];
  const page = await openAsNewPerson(browser, "Test Importer");
  watchForProblems(page, problems);
  await choosePhotos(page, 1);
  await expectGoodPage(page, "Read an old card");
  await page.getByRole("button", { name: "Read it" }).click();
  await expect(heading(page)).toHaveText("Reading the card");

  // It goes on by itself, and waits in the cookbook.
  await expect(heading(page)).toHaveText("Is this what the card says?");
  await page.getByRole("link", { name: "Back to My cookbook" }).click();
  await page.getByRole("link", { name: "Check “Test cardamom buns”" }).click();
  const count = page.locator("#doubts");
  await expect(count).toHaveText("Two things were hard to read");
  const strips = page.getByRole("img", { name: "This part of the card" });
  await expect(strips).toHaveCount(2);
  // The part is larger than on the whole card.
  const original = page.getByRole("img", { name: "Original" });
  const scale = await original.evaluate(
    (card: HTMLImageElement) => card.clientWidth / card.naturalWidth,
  );
  const partScale = await strips
    .first()
    .evaluate((part: SVGSVGElement) => part.getScreenCTM()!.a);
  expect(partScale).toBeGreaterThan(scale * 1.5);
  await expectGoodPage(page, "Is this what the card says?");

  const choice = (name: string) =>
    page.getByRole("radio", { name, exact: true });
  const flour = row(page, "Ingredient 1");
  await expect(flour).toHaveAccessibleDescription(/Hard to read/);
  await choice("2 c. flour").check();
  await expect(flour).toHaveValue("2 c. flour");
  await expect(flour).not.toHaveAccessibleDescription(/Hard to read/);
  await expect(count).toHaveText("One more to check");
  await choice("3 c. flour").check();
  await expect(flour).toHaveValue("3 c. flour");
  await choice("2 c. flour").check();
  await page.getByRole("button", { name: "Save recipe" }).click();

  // The other line stays marked until someone looks at the card.
  await expect(heading(page)).toHaveText("Test cardamom buns");
  await expect(page.getByLabel("2 c. flour")).toBeVisible();
  await expect(page.getByText("Hard to read on the original")).toHaveCount(1);
  await expect(page.getByRole("img", { name: "Original" })).toBeVisible();
  await page.getByRole("link", { name: "Edit" }).click();
  await expect(count).toHaveText("One thing was hard to read");
  await choice("1 T. cardamom").check();
  await expect(count).toHaveText("It is checked");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(heading(page)).toHaveText("Test cardamom buns");
  await expect(page.getByText("Hard to read on the original")).toHaveCount(0);
  await page.goto("/");
  await expect(page.getByText("Waiting for you")).toHaveCount(0);
  expect(problems).toEqual([]);
  await page.context().close();
});

test("several recipes are checked one by one, or put together (IMP-4)", async ({
  browser,
}, { project }) => {
  test.skip(project.name.startsWith("postgres"), "It has no AI model.");
  const page = await openAsNewPerson(browser, "Test Collector");
  await choosePhotos(page, 2);
  await page.getByRole("button", { name: "Read it" }).click();
  await expect(heading(page)).toHaveText("We found two recipes");
  await expectGoodPage(page, "We found two recipes");
  await page.getByRole("link", { name: "Check the next one" }).click();
  await page.getByRole("button", { name: "Save recipe" }).click();
  await expect(heading(page)).toHaveText("We found two recipes");
  await expect(page.getByRole("link", { name: /buns Saved/ })).toBeVisible();
  await page.getByRole("link", { name: "Check the next one" }).click();
  await page.getByText("Leave this one out").click();
  await page.getByRole("button", { name: "Leave it out" }).click();
  await expect(heading(page)).toHaveText("My cookbook");

  await choosePhotos(page, 2);
  await page.getByRole("button", { name: "Read it" }).click();
  await expect(heading(page)).toHaveText("We found two recipes");
  await page.getByText("Do some of them belong together?").click();
  await page.getByLabel("Test cardamom buns").check();
  await page.getByLabel("Test pea soup").check();
  await page.getByRole("button", { name: "Put them in one recipe" }).click();
  await expect(heading(page)).toHaveText("Is this what the card says?");
  await expect(page.getByLabel("Notes")).toHaveValue("Test pea soup");
  await page.context().close();
});

test("photos that cannot be read are not lost (IMP-8)", async ({ browser }, {
  project,
}) => {
  test.skip(project.name.startsWith("postgres"), "It has no AI model.");
  const page = await openAsNewPerson(browser, "Test Darkroom");
  await choosePhotos(page, 3);
  await page.getByRole("button", { name: "Read it" }).click();
  await expect(heading(page)).toHaveText("We could not read this one");
  await expect(page.getByText("Too dark to read")).toBeVisible();
  await expectGoodPage(page, "We could not read this one");
  const photo = page.getByRole("img", { name: "Photo 1" });
  const before = (await photo.getAttribute("src"))!;
  await page
    .getByLabel("Take photo 1 again")
    .setInputFiles(await drawCard(page));
  await expect(photo).not.toHaveAttribute("src", before);
  await page.getByRole("button", { name: "Write it yourself" }).click();
  await expect(heading(page)).toHaveText("Write it down");
  const originals = page.getByRole("img", { name: /^Original/ });
  await expect(originals).toHaveCount(3);
  await page.context().close();
});

test("without an AI model, a photo starts a recipe too (IMP-9)", async ({
  browser,
}, { project }) => {
  test.skip(!project.name.startsWith("postgres"), "It has an AI model.");
  const problems: string[] = [];
  const page = await openAsNewPerson(browser, "Test Writer");
  watchForProblems(page, problems);
  await choosePhotos(page, 2);
  await page.getByRole("button", { name: "Remove photo 2" }).click();
  await expectGoodPage(page, "Start from an old card");
  await page.getByRole("button", { name: "Write it beside the card" }).click();
  await expect(heading(page)).toHaveText("Write it down");
  await page.getByLabel("What is it called?").fill("Test plum cake");
  await expectGoodPage(page, "Write it down");
  await page.getByRole("button", { name: "Save recipe" }).click();
  await expect(heading(page)).toHaveText("Test plum cake");
  const original = page.getByRole("img", { name: "Original" });
  await expect(original).toHaveJSProperty("naturalHeight", 2576);
  expect(problems).toEqual([]);
  await page.context().close();
});

test("a HEIC photo and the pages of a PDF become photos (IMP-1, IMP-2)", async ({
  browser,
}) => {
  const problems: string[] = [];
  const page = await openAsNewPerson(browser, "Test Archivist");
  watchForProblems(page, problems);
  await choosePhotos(page, 1);
  const files = page.locator("input[type=file]");
  const pdf = makePdf("3 c. flour", "Bake till golden");
  await files.setInputFiles([
    // As from Windows, which does not say what it is
    { ...pdf, name: "card.heic", mimeType: "", buffer: readFileSync(heic) },
    pdf,
  ]);
  const photo = (number: number) =>
    page.getByRole("img", { name: `Photo ${number}` });
  await expect(photo(4)).toBeVisible();
  for (const number of [2, 3, 4]) {
    await expect.poll(() => countDarkDots(photo(number))).toBeGreaterThan(20);
  }

  const pages = Array.from({ length: 7 }, () => "Page");
  await files.setInputFiles(makePdf(...pages));
  await expect(alertOn(page)).toHaveText(/7 pages, and only 6 fit here/);
  const broken = { ...pdf, buffer: Buffer.from("%PDF-1.7 made up") };
  await files.setInputFiles(broken);
  await expect(alertOn(page)).toHaveText(/This PDF cannot be opened/);
  await expect(page.getByRole("img", { name: /^Photo/ })).toHaveCount(4);

  await page.getByRole("button", { name: /^Write it/ }).click();
  await expect(heading(page)).toHaveText("Write it down");
  const originals = page.getByRole("img", { name: /^Original/ });
  await expect(originals).toHaveCount(4);
  // As the workers read files that anyone could have made
  const { headers } = await page.evaluate(async () => {
    const worker = await fetch("/libraries/heic/heic.worker.js");
    return { headers: Object.fromEntries(worker.headers) };
  });
  expect(headers["content-security-policy"]).toContain("default-src 'none'");
  expect(problems).toEqual([]);
  await page.context().close();
});
