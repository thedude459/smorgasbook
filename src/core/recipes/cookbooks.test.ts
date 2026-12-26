import { beforeEach, describe, expect, it } from "vitest";
import { MemoryDataStore } from "../../adapters/data/memory/memory-data-store";
import type { Person } from "../accounts/person";
import type { AppErrorKind } from "../errors";
import { Cookbooks } from "./cookbooks";
import { recipeFormSchema, toRecipeForm, type RecipeForm } from "./recipe-form";

const now = new Date("2026-03-01T12:00:00.000Z");
const later = new Date("2027-03-01T12:00:00.000Z");

const form: RecipeForm = {
  title: " Test köttbullar ",
  fromPerson: "Grandma Test",
  description: "Every winter.\r\n\r\nNobody measured.",
  servings: "4 to 6",
  prepTime: "",
  cookTime: "until brown",
  ingredients: "  butter the size of an egg \r\n\r\n½ onion\n",
  steps: "Mix.\nFry.",
  notes: "",
  language: "sv",
};

let clock: Date;
let store: MemoryDataStore;
let cookbooks: Cookbooks;
let people: Record<"ann" | "ben" | "eve", Person>;

beforeEach(async () => {
  clock = now;
  store = new MemoryDataStore();
  cookbooks = new Cookbooks(store, () => clock);
  people = {
    ann: await addPerson("ann", true),
    ben: await addPerson("ben"),
    eve: await addPerson("eve"),
  };
  // Ann owns a family with Ben. Eve is in another one.
  await addFamily("family", people.ann, people.ben);
  await addFamily("others", people.eve);
});

async function addPerson(id: string, isHost = false): Promise<Person> {
  const email = `${id}@example.com`;
  const person = { id, name: `Test ${id}`, email, isHost, createdAt: now };
  const account = {
    person,
    passwordHash: "hash",
    cookbookId: `${id}-book`,
    cookbookName: "My cookbook",
  };
  if (isHost) await store.createHost(account);
  else {
    const tokenHash = `invite-${id}`;
    await store.addInvitation({
      tokenHash,
      familyId: null,
      createdBy: "ann",
      expiresAt: later,
    });
    await store.createAccount(account, tokenHash, now);
  }
  return person;
}

async function addFamily(id: string, owner: Person, member?: Person) {
  const family = { id, name: `Test ${id}`, createdAt: now };
  const cookbook = { id: `${id}-book`, name: "Family cookbook" };
  await store.createFamily(family, cookbook, owner.id);
  if (!member) return;
  const tokenHash = `invite-to-${id}`;
  await store.addInvitation({
    tokenHash,
    familyId: id,
    createdBy: owner.id,
    expiresAt: later,
  });
  await store.joinFamily(member.id, tokenHash, now);
}

function failure(kind: AppErrorKind, message = /./) {
  return expect.objectContaining({
    name: "AppError",
    kind,
    message: expect.stringMatching(message),
  });
}

describe("who may open a cookbook (SHR-1, SHR-2)", () => {
  const everyWay: [
    string,
    (who: Person | null, book: string) => Promise<unknown>,
  ][] = [
    ["open", (who, book) => cookbooks.open(who, book)],
    ["read", (who, book) => cookbooks.findRecipe(who, book, `in-${book}`)],
    ["add", (who, book) => cookbooks.addRecipe(who, book, form)],
    [
      "edit",
      (who, book) =>
        cookbooks.editRecipe(
          who,
          { cookbookId: book, id: `in-${book}`, version: 1 },
          form,
        ),
    ],
  ];

  beforeEach(async () => {
    for (const book of ["ann-book", "family-book"]) {
      await store.addRecipes([
        {
          id: `in-${book}`,
          cookbookId: book,
          content: { ...recipeFormSchema.parse(form), tags: [] },
          addedBy: "ann",
          addedAt: now,
          changedBy: "ann",
          changedAt: now,
          version: 1,
          deletedAt: null,
          copiedFrom: null,
        },
      ]);
    }
  });

  describe.each(everyWay)("%s", (_, act) => {
    it.each([
      ["ann", "ann-book"],
      ["ann", "family-book"],
      ["ben", "family-book"],
    ] as const)("%s may, in %s", async (who, book) => {
      await act(people[who], book);
    });

    it.each([
      ["ben", "ann-book"],
      ["eve", "ann-book"],
      ["eve", "family-book"],
      ["ann", "eve-book"], // Not even the host
      ["ann", "no-such-book"],
    ] as const)("%s may not, in %s", async (who, book) => {
      await expect(act(people[who], book)).rejects.toEqual(
        failure("not-found", /cookbook is not here/),
      );
    });

    it("a stranger may not", async () => {
      await expect(act(null, "ann-book")).rejects.toEqual(
        failure("not-signed-in"),
      );
    });

    it("a former member may not (FAM-4)", async () => {
      await store.removeFamilyMember("family", "ben");
      await expect(act(people.ben, "family-book")).rejects.toEqual(
        failure("not-found"),
      );
    });
  });

  it("finds a recipe only in its own cookbook", async () => {
    await expect(
      cookbooks.findRecipe(people.ben, "family-book", "in-ann-book"),
    ).rejects.toEqual(failure("not-found", /recipe is not here/));
  });
});

describe("writing recipes", () => {
  it("keeps the words as written (BOOK-1, BOOK-3, LANG-1)", async () => {
    const id = await cookbooks.addRecipe(people.ann, "ann-book", form);
    const recipe = await cookbooks.findRecipe(people.ann, "ann-book", id);
    expect(recipe).toMatchObject({ addedBy: "ann", addedAt: now, version: 1 });
    expect(recipe.content).toEqual({
      title: "Test köttbullar",
      fromPerson: "Grandma Test",
      description: "Every winter.\n\nNobody measured.",
      servings: "4 to 6",
      prepTime: "",
      cookTime: "until brown",
      ingredients: ["butter the size of an egg", "½ onion"],
      steps: ["Mix.", "Fry."],
      notes: "",
      tags: [],
      language: "sv",
    });
    const again = recipeFormSchema.parse(toRecipeForm(recipe.content));
    expect({ ...again, tags: [] }).toEqual(recipe.content);
  });

  it("lists the person's own recipes by title", async () => {
    for (const title of ["pie", "Apple cake", "Éclair"]) {
      await cookbooks.addRecipe(people.ann, "ann-book", { ...form, title });
    }
    const { recipes } = await cookbooks.openOwn(people.ann);
    const titles = recipes.map((recipe) => recipe.content.title);
    expect(titles).toEqual(["Apple cake", "Éclair", "pie"]);
  });

  it.each([
    ["no title", { title: "  " }, /title/],
    ["a huge title", { title: "x".repeat(201) }, /at most 200/],
    ["a huge text", { notes: "x".repeat(20_001) }, /at most 20,000/],
    ["an unknown language", { language: "<script>" }, /language/],
  ])("explains %s", async (_, change, message) => {
    await expect(
      cookbooks.addRecipe(people.ann, "ann-book", { ...form, ...change }),
    ).rejects.toEqual(failure("invalid-input", message));
  });

  it("saves an edit, and keeps what the form does not show", async () => {
    const id = await cookbooks.addRecipe(people.ann, "family-book", form);
    const { content } = await cookbooks.findRecipe(
      people.ann,
      "family-book",
      id,
    );
    await store.updateRecipe({
      cookbookId: "family-book",
      id,
      version: 1,
      content: { ...content, tags: ["winter"] },
      changedBy: "ann",
      changedAt: now,
    });
    clock = later;
    const edited = { cookbookId: "family-book", id, version: 2 };
    await cookbooks.editRecipe(people.ben, edited, { ...form, title: "New" });
    expect(
      await cookbooks.findRecipe(people.ann, "family-book", id),
    ).toMatchObject({
      content: { title: "New", tags: ["winter"] },
      addedBy: "ann",
      changedBy: "ben",
      changedAt: later,
      version: 3,
    });
  });

  it("never overwrites someone else's edit (BOOK-2)", async () => {
    const id = await cookbooks.addRecipe(people.ann, "family-book", form);
    const edited = { cookbookId: "family-book", id, version: 1 };
    await cookbooks.editRecipe(people.ben, edited, { ...form, title: "Ben's" });
    await expect(
      cookbooks.editRecipe(people.ann, edited, { ...form, title: "Ann's" }),
    ).rejects.toEqual(failure("changed-by-someone-else", /nothing was saved/));
    const recipe = await cookbooks.findRecipe(people.ann, "family-book", id);
    expect(recipe.content.title).toBe("Ben's");
  });
});
