import { beforeEach, describe, expect, it } from "vitest";
import { MemoryDataStore } from "../../adapters/data/memory/memory-data-store";
import { addFamily, addPerson } from "../../../tests/people";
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
    ann: await addPerson(store, "ann"),
    ben: await addPerson(store, "ben"),
    eve: await addPerson(store, "eve"),
  };
  // Ann owns a family with Ben. Eve is in another one.
  await addFamily(store, "family", people.ann, people.ben);
  await addFamily(store, "others", people.eve);
});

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

describe("copying recipes (SHR-3, SHR-4)", () => {
  let id: string;

  beforeEach(async () => {
    id = await cookbooks.addRecipe(people.ann, "ann-book", form);
  });

  it("copies with the credit, and keeps the two apart", async () => {
    const from = { cookbookId: "ann-book", id };
    const copyId = await cookbooks.copyRecipe(people.ann, from, "family-book");
    const copy = await cookbooks.findRecipe(people.ben, "family-book", copyId);
    const original = await cookbooks.findRecipe(people.ann, "ann-book", id);
    expect(copy.content).toEqual(original.content);
    expect(copy).toMatchObject({ copiedFrom: id, addedBy: "ann", version: 1 });

    const edited = { cookbookId: "family-book", id: copyId, version: 1 };
    await cookbooks.editRecipe(people.ben, edited, { ...form, title: "New" });
    expect(await cookbooks.findRecipe(people.ann, "ann-book", id)).toEqual(
      original,
    );

    const back = { cookbookId: "family-book", id: copyId };
    await cookbooks.copyRecipe(people.ben, back, "ben-book");
    const { recipes } = await cookbooks.openOwn(people.ben);
    expect(recipes.map((recipe) => recipe.content.title)).toEqual(["New"]);
  });

  it.each([
    ["out of a cookbook they may not open", "ben", "ann-book", "ben-book"],
    ["into a cookbook they may not open", "ann", "ann-book", "ben-book"],
    ["through the wrong cookbook", "ann", "family-book", "ann-book"],
  ] as const)("nobody copies %s", async (_, who, cookbookId, to) => {
    await expect(
      cookbooks.copyRecipe(people[who], { cookbookId, id }, to),
    ).rejects.toEqual(failure("not-found"));
    for (const book of ["ann-book", "ben-book", "family-book"]) {
      const count = book === "ann-book" ? 1 : 0;
      expect(await store.listRecipes(book)).toHaveLength(count);
    }
  });
});

describe("what someone sees", () => {
  it("lists only their cookbooks, their own first (FAM-3)", async () => {
    await addFamily(store, "aunts", people.ben);
    const names = async (who: Person) =>
      (await cookbooks.list(who)).map((each) => each.name);
    expect(await names(people.ben)).toEqual([
      "My cookbook",
      "Test aunts",
      "Test family",
    ]);
    expect(await names(people.eve)).toEqual(["My cookbook", "Test others"]);
    await expect(cookbooks.list(null)).rejects.toEqual(
      failure("not-signed-in"),
    );
  });

  it("says who added and changed a family's recipe (SHR-2)", async () => {
    const id = await cookbooks.addRecipe(people.ben, "family-book", form);
    const edited = { cookbookId: "family-book", id, version: 1 };
    await cookbooks.editRecipe(people.ann, edited, form);
    const open = () => cookbooks.openRecipe(people.ann, "family-book", id);
    expect((await open()).credits).toEqual({
      addedBy: "Test ben",
      changedBy: "Test ann",
    });
    await store.removePerson("ben");
    expect((await open()).credits).toEqual({
      addedBy: null,
      changedBy: "Test ann",
    });
    const own = await cookbooks.addRecipe(people.ann, "ann-book", form);
    const { credits } = await cookbooks.openRecipe(people.ann, "ann-book", own);
    expect(credits).toBeNull();
  });
});
