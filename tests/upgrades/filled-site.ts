import type { DataStore } from "../../src/core/ports/data-store";
import {
  recipeContentSchema,
  type Recipe,
} from "../../src/core/recipes/recipe";

const then = new Date("2026-03-01T12:00:00.000Z");
const later = new Date("2099-01-01T00:00:00.000Z");

const doubt = (text: string, scanId: string) => ({
  field: "ingredients",
  text,
  otherReadings: ["1¼ cups peas"],
  place: { scanId, top: 20, bottom: 30, left: 5, right: 95 },
});

const recipe: Recipe = {
  id: "soup",
  cookbookId: "family-book",
  content: recipeContentSchema.parse({
    title: "Crème d'Ærtesuppe 🥣",
    fromPerson: "Grandma Test",
    description:
      'She called it "the good one".\nWe never asked why; 100% true.',
    servings: "4 to 6",
    prepTime: "a while",
    cookTime: "until done",
    ingredients: ["# For the soup", "1½ cups peas", "a pinch of salt"],
    steps: ["Soak\\rinse the peas.", "Cook them."],
    notes: "Better the next day",
    tags: ["soup", "winter"],
    language: "sv",
    unsure: [doubt("1½ cups peas", "front")],
  }),
  scans: [],
  photo: null,
  addedBy: "member",
  addedAt: then,
  changedBy: "host",
  changedAt: then,
  version: 3,
  deletedAt: null,
  copiedFrom: null,
};

/** Puts something made up in every table of an empty site. */
export async function fillSite(store: DataStore): Promise<void> {
  const invite = (tokenHash: string, familyId: string | null) =>
    store.addInvitation({
      tokenHash,
      familyId,
      createdBy: "host",
      expiresAt: later,
    });
  const account = (id: string) => ({
    person: {
      id,
      name: `Test ${id}`,
      email: `${id}@example.com`,
      isHost: id === "host",
      createdAt: then,
    },
    passwordHash: `made-up hash of ${id}`,
    cookbookId: `${id}-book`,
    cookbookName: `The book of ${id}`,
  });
  await store.createHost(account("host"));
  await invite("to the site", null);
  await store.createAccount(account("member"), "to the site", then);
  await store.createFamily(
    { id: "family", name: "The Test family", createdAt: then },
    { id: "family-book", name: "The Test cookbook" },
    "host",
  );
  await invite("to the family", "family");
  await store.joinFamily("member", "to the family", then);
  await invite("not used yet", "family");
  await store.addSession({
    tokenHash: "session",
    personId: "member",
    expiresAt: later,
    endsAt: later,
  });
  await store.addPasswordReset({
    tokenHash: "reset",
    personId: "member",
    expiresAt: later,
  });
  await store.countUp("counter", then, later);
  await store.addSecondStep({
    personId: "host",
    key: "made-up key",
    lastStep: 1,
    backupCodeHashes: ["used", "not used"],
  });
  await store.useBackupCode("host", "used");

  for (const id of [
    "front",
    "back",
    "photo",
    "small",
    "card",
    "dark",
    "unused",
  ]) {
    const type = id === "back" ? "application/pdf" : "image/jpeg";
    await store.addScan({ id, type, addedAt: then, hash: `hash of ${id}` });
  }
  const content = recipeContentSchema.parse({ title: "Only a title" });
  await store.addRecipes([
    recipe,
    { ...recipe, id: "copy", cookbookId: "member-book", copiedFrom: "soup" },
    { ...recipe, id: "plain", content, version: 1 },
    { ...recipe, id: "deleted", content },
  ]);
  await store.deleteRecipe("family-book", "deleted", then);
  await store.attachScan("family-book", "soup", "front");
  await store.attachScan("family-book", "soup", "back");
  await store.setPhoto("family-book", "soup", {
    id: "photo",
    smallId: "small",
  });
  const pie = recipeContentSchema.parse({
    title: "Pie",
    ingredients: ["1½ cups peas"],
    unsure: [doubt("1½ cups peas", "card")],
  });
  await store.addImport({
    id: "import",
    cookbookId: "family-book",
    addedBy: "member",
    addedAt: then,
    progress: {
      kind: "read",
      recipes: [{ id: "pie", content: pie, scanIds: ["card"], isSaved: false }],
      unreadable: [{ scanId: "dark", problem: "too-dark" }],
    },
    version: 1,
  });
  await store.setImportPage("import", 0, "card");
  await store.setImportPage("import", 1, "dark");
  // The one that nothing has
  await store.discardUnusedScans(later);

  for (const recipeId of [null, "soup"]) {
    await store.addShareLink({
      secret: `made-up secret ${recipeId}`,
      cookbookId: "family-book",
      recipeId,
      showsScans: recipeId !== null,
      createdBy: "host",
      createdAt: then,
    });
  }
}

/** Reads it all back, in the form that JSON gives it. */
export async function readSite(store: DataStore): Promise<unknown> {
  const people = [];
  for (const id of ["host", "member"]) {
    people.push({
      person: await store.findPerson(id),
      credentials: await store.findCredentials(`${id}@example.com`),
      families: await store.listFamiliesOf(id),
      cookbook: await store.findCookbookOf({ kind: "person", personId: id }),
      secondStep: await store.findSecondStep(id),
      imports: await store.listImports(id),
    });
  }
  const cookbooks = [];
  for (const id of ["host-book", "member-book", "family-book"]) {
    cookbooks.push({
      cookbook: await store.findCookbook(id),
      recipes: inOrder(await store.listRecipes(id), (one) => one.id),
      deleted: inOrder(await store.listDeletedRecipes(id), (one) => one.id),
      shareLinks: inOrder(await store.listShareLinks(id), (one) => one.secret),
    });
  }
  const site = {
    people,
    cookbooks,
    members: inOrder(
      await store.listFamilyMembers("family"),
      (one) => one.person.id,
    ),
    session: await store.findSession("session", then),
    passwordReset: await store.findPasswordReset("reset", then),
    invitation: await store.findInvitation("not used yet", then),
    count: await store.readCount("counter", then),
    discardedScans: await store.discardUnusedScans(new Date(0)),
    isSetUp: !(await store.createHost({
      person: {
        id: "second",
        name: "Second host",
        email: "second@example.com",
        isHost: true,
        createdAt: then,
      },
      passwordHash: "",
      cookbookId: "second-book",
      cookbookName: "",
    })),
  };
  return JSON.parse(JSON.stringify(site));
}

/** The store promises no order. */
function inOrder<T>(list: T[], key: (one: T) => string): T[] {
  return list.toSorted((a, b) => (key(a) < key(b) ? -1 : 1));
}
