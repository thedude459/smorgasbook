import { expect, test, type Page } from "@playwright/test";
import { drawCard, findPaths, heading, openAsNewPerson } from "./helpers";

/** Pages that open for whoever holds the secret, so not about access. */
const byLink = [
  "/join/[secret]",
  "/reset/[secret]",
  "/shared/[secret]",
  "/shared/[secret]/recipes/[recipeId]",
  "/shared/[secret]/recipes/[recipeId]/scans/[scanId]",
];

/** What only an owner of the family may open, not its other members. */
const ownersOnly = [
  "/cookbooks/[cookbookId]/backup",
  "/cookbooks/[cookbookId]/download",
  "/cookbooks/[cookbookId]/sharing/qr-code",
];

/** Nobody else sees what someone has not saved, even in their family. */
const ownImport = "/cookbooks/[cookbookId]/imports/";

const paths = findPaths().filter((path) => !byLink.includes(path));
const familyPaths = paths.filter((path) => path.includes("["));

/** Words that only the family may see. */
const secrets = /The Private Family|Secret test soup/;

test("signed-in people reach only what is theirs (SHR-1, SHR-2)", async ({
  browser,
}) => {
  const owner = await openAsNewPerson(browser, "Test Owner");
  const member = await openAsNewPerson(browser, "Test Member");
  const outsider = await openAsNewPerson(browser, "Test Outsider");
  const ids = await startFamily(owner, member);
  const open = async (who: Page, path: string) => {
    const { pageId } = ids;
    const own = path.startsWith(ownImport) ? { ...ids, scanId: pageId! } : ids;
    const response = await who.request.get(fill(path, own));
    return { status: response.status(), text: await response.text() };
  };

  expect(familyPaths).toEqual(expect.arrayContaining(ownersOnly));
  for (const path of familyPaths) {
    // First that the address is right, or the refusals would prove nothing.
    expect(await open(owner, path), path).toMatchObject({ status: 200 });

    const isClosed = ownersOnly.includes(path) || path.startsWith(ownImport);
    const asMember = isClosed ? 404 : 200;
    expect(await open(member, path), path).toMatchObject({ status: asMember });

    const refused = await open(outsider, path);
    expect(refused.status, path).toBe(404);
    expect(refused.text, path).not.toMatch(secrets);
  }
  for (const path of paths.filter((each) => !familyPaths.includes(each))) {
    expect((await open(outsider, path)).text, path).not.toMatch(secrets);
  }
  for (const hostOnly of ["/people", "/account/codes"]) {
    expect((await open(outsider, hostOnly)).status, hostOnly).toBe(404);
  }

  for (const page of [owner, member, outsider]) await page.context().close();
});

/** @returns the ids that go in the addresses of its pages */
async function startFamily(
  owner: Page,
  member: Page,
): Promise<Record<string, string>> {
  await owner.goto("/families");
  await owner.getByLabel("Name of the family").fill("The Private Family");
  await owner.getByRole("button", { name: "Start a family" }).click();
  await expect(heading(owner)).toHaveText("The Private Family");
  const familyId = lastPart(owner);
  await owner.getByRole("button", { name: "Invite someone" }).click();
  await member.goto(await owner.getByLabel("Link to pass on").inputValue());
  await member.getByRole("button", { name: "Join this family" }).click();
  await expect(member).toHaveURL("/families");

  await owner.getByRole("link", { name: "Open the cookbook" }).click();
  await expect(owner).toHaveURL(/cookbooks/);
  const cookbookId = lastPart(owner);
  await owner.getByRole("link", { name: "Add a recipe" }).click();
  await owner.getByLabel("What is it called?").fill("Secret test soup");
  await owner.getByRole("button", { name: "Save recipe" }).click();
  await expect(heading(owner)).toHaveText("Secret test soup");
  const recipeId = lastPart(owner);

  await owner.goto(`/cookbooks/${cookbookId}/recipes/${recipeId}/scans`);
  await owner.getByLabel("Photos or a PDF").setInputFiles({
    name: "card.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("%PDF-1.7 Secret test soup"),
  });
  await owner.getByRole("button", { name: "Add", exact: true }).click();
  const scan = owner.getByRole("link", { name: "Scan 1, a PDF" });
  const scanId = (await scan.getAttribute("href"))!.split("/").at(-1)!;

  await owner.goto(`/cookbooks/${cookbookId}/sharing`);
  await owner.getByRole("button", { name: "Make a link" }).click();
  await expect(owner.getByLabel("Link to pass on")).toBeVisible();

  const imported = await startImport(owner, cookbookId);
  return { familyId, cookbookId, recipeId, scanId, ...imported };
}

async function startImport(owner: Page, cookbookId: string) {
  await owner.goto(`/cookbooks/${cookbookId}/import`);
  await owner
    .getByLabel("Take or choose photos or PDFs")
    .setInputFiles(await drawCard(owner));
  await owner.getByRole("button", { name: /^Write it/ }).click();
  await expect(heading(owner)).toHaveText("Write it down");
  const [importId, , foundId] = owner.url().split("/").slice(-3);
  const photo = owner.getByRole("img", { name: "Original" });
  const pageId = (await photo.getAttribute("src"))!.split("/").at(-1)!;
  return { importId: importId!, foundId: foundId!, pageId };
}

function lastPart(page: Page): string {
  return page.url().split("/").at(-1)!;
}

function fill(path: string, ids: Record<string, string>): string {
  return path.replace(/\[([^\]]+)\]/g, (_, name: string) => {
    const id = ids[name];
    if (!id) throw new Error(`Tell this test what goes in ${path}.`);
    return id;
  });
}
