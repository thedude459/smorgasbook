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

const photo = {
  id: "scan",
  type: "image/jpeg",
  addedAt: now,
  hash: "of the photo",
} as const;

function failure(kind: AppErrorKind, message = /./) {
  return expect.objectContaining({
    name: "AppError",
    kind,
    message: expect.stringMatching(message),
  });
}

/** A cookbook that fits in one download. */
const whole = {
  withScans: true,
  part: { number: 1, count: 1, from: "", to: null },
  look: { style: "", stylePlate: () => ({ letter: "", colour: 1 }) },
};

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
    ["delete", (who, book) => cookbooks.deleteRecipe(who, book, `in-${book}`)],
    ["see deleted", (who, book) => cookbooks.listDeleted(who, book)],
    [
      "undo a delete",
      async (who, book) => {
        await store.deleteRecipe(book, `in-${book}`, now);
        await cookbooks.restoreRecipe(who, book, `in-${book}`);
      },
    ],
  ];

  beforeEach(async () => {
    for (const book of ["ann-book", "family-book"]) {
      await store.addRecipes([
        {
          id: `in-${book}`,
          cookbookId: book,
          content: { ...recipeFormSchema.parse(form), tags: [], unsure: [] },
          addedBy: "ann",
          addedAt: now,
          changedBy: "ann",
          changedAt: now,
          version: 1,
          deletedAt: null,
          copiedFrom: null,
          scans: [],
          photo: null,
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
      unsure: [],
    });
    const again = recipeFormSchema.parse(toRecipeForm(recipe.content));
    expect({ ...again, tags: [], unsure: [] }).toEqual(recipe.content);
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

describe("checking what is written", () => {
  const add = (changes: Partial<RecipeForm>) =>
    cookbooks.addRecipe(people.ann, "ann-book", { ...form, ...changes });
  const rows = (count: number) => "salt\n".repeat(count);

  it("explains every problem, by field (BOOK-14)", async () => {
    await expect(
      add({ title: " ", servings: "x".repeat(201), language: "xx" }),
    ).rejects.toMatchObject({
      kind: "invalid-input",
      message: expect.stringMatching(/title.*servings.*language/),
      fields: {
        title: "Please give the recipe a title.",
        servings: "The servings can have at most 200 characters.",
        language: "Please choose a language from the list.",
      },
    });
  });

  it.each(["\u200b\u200d", "\u202e \u0000", "\n"])(
    "refuses a title nobody can see (BOOK-15)",
    async (title) => {
      await expect(add({ title })).rejects.toEqual(
        failure("invalid-input", /title/),
      );
    },
  );

  it("removes invisible characters (BOOK-15)", async () => {
    const id = await add({
      title: "Test\u202e tea\nand cake",
      steps: "a\u0007",
    });
    const { content } = await cookbooks.findRecipe(people.ann, "ann-book", id);
    expect(content).toMatchObject({ title: "Test tea and cake", steps: ["a"] });
  });

  it("limits the number of ingredients and steps (BOOK-16)", async () => {
    await add({ ingredients: rows(300), steps: rows(300) });
    await expect(add({ ingredients: rows(301) })).rejects.toEqual(
      failure("invalid-input", /at most 300 ingredients/),
    );
    await expect(add({ steps: rows(301) })).rejects.toEqual(
      failure("invalid-input", /at most 300 steps/),
    );
  });

  it("still edits a recipe from before that limit (BOOK-16)", async () => {
    const id = await add({});
    const old = (await store.findRecipe("ann-book", id))!;
    const content = { ...old.content, steps: Array<string>(320).fill("Stir.") };
    await store.addRecipes([{ ...old, id: "old", content }]);
    const edit = (version: number, count: number) =>
      cookbooks.editRecipe(
        people.ann,
        { cookbookId: "ann-book", id: "old", version },
        { ...form, steps: rows(count) },
      );
    await expect(edit(1, 321)).rejects.toEqual(
      failure("invalid-input", /at most 320 steps/),
    );
    await edit(1, 320);
    await edit(2, 10);
    await expect(edit(3, 301)).rejects.toEqual(failure("invalid-input"));
  });

  it("limits the number of recipes, however they arrive (BOOK-16)", async () => {
    const id = await add({ title: "Test other" });
    const { file } = await cookbooks.download(people.ann, "ann-book", whole);
    const first = (await store.findRecipe("ann-book", id))!;
    const fill = (count: number) =>
      store.addRecipes(
        Array.from({ length: count }, (_, i) => ({
          ...first,
          id: `${count}-${i}`,
          cookbookId: "family-book",
          content: { ...first.content, title: `Test ${i}` },
        })),
      );
    await fill(4_998);
    const from = { cookbookId: "ann-book", id };
    await cookbooks.copyRecipe(people.ann, from, "family-book");
    const last = await cookbooks.addRecipe(people.ann, "family-book", form);
    // Deleting makes no room until the recipe is gone for good.
    await cookbooks.deleteRecipe(people.ann, "family-book", last);

    const full = failure("limit-reached", /too full.*5,000/);
    const book = "family-book";
    const other = file.replaceAll("Test other", "Test new");
    await expect(cookbooks.addRecipe(people.ann, book, form)).rejects.toEqual(
      full,
    );
    await expect(cookbooks.copyRecipe(people.ann, from, book)).rejects.toEqual(
      full,
    );
    await expect(cookbooks.restore(people.ann, book, other)).rejects.toEqual(
      full,
    );
    expect(await store.countRecipes(book)).toBe(5_000);
  });
});

describe("copying recipes (SHR-3, SHR-4)", () => {
  let id: string;

  beforeEach(async () => {
    id = await cookbooks.addRecipe(people.ann, "ann-book", form);
  });

  it("copies with the credit, and keeps the two apart", async () => {
    const from = { cookbookId: "ann-book", id };
    const scan = { ...photo, addedAt: now };
    await store.addScan(scan);
    await store.attachScan("ann-book", id, "scan");
    const dish = { id: "scan", smallId: "scan" };
    await store.setPhoto("ann-book", id, dish);
    const copyId = await cookbooks.copyRecipe(people.ann, from, "family-book");
    const copy = await cookbooks.findRecipe(people.ben, "family-book", copyId);
    const original = await cookbooks.findRecipe(people.ann, "ann-book", id);
    expect(copy.content).toEqual(original.content);
    expect(copy).toMatchObject({ copiedFrom: id, addedBy: "ann", version: 1 });
    expect(copy.scans).toEqual([scan]);
    expect(copy.photo).toEqual(dish);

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

describe("undoing a delete (BOOK-10)", () => {
  const day = 24 * 60 * 60_000;
  const daysLater = (days: number) => new Date(now.getTime() + days * day);
  let id: string;

  beforeEach(async () => {
    id = await cookbooks.addRecipe(people.ann, "family-book", form);
    await cookbooks.deleteRecipe(people.ben, "family-book", id);
  });

  it("takes the recipe away, and says until when it can come back", async () => {
    const { recipes } = await cookbooks.open(people.ann, "family-book");
    expect(recipes).toEqual([]);
    const { deleted } = await cookbooks.listDeleted(people.ann, "family-book");
    expect(deleted).toMatchObject([
      { recipe: { id }, deletedAt: now, goneAfter: daysLater(30) },
    ]);
  });

  it("restores it for 30 days, with its credit", async () => {
    clock = daysLater(30);
    await cookbooks.restoreRecipe(people.ann, "family-book", id);
    const recipe = await cookbooks.findRecipe(people.ben, "family-book", id);
    expect(recipe).toMatchObject({ addedBy: "ann", version: 1 });
    const { deleted } = await cookbooks.listDeleted(people.ann, "family-book");
    expect(deleted).toEqual([]);
  });

  it("refuses after that", async () => {
    clock = new Date(daysLater(30).getTime() + 1);
    await expect(
      cookbooks.restoreRecipe(people.ann, "family-book", id),
    ).rejects.toEqual(failure("not-found", /no longer among the deleted/));
  });

  it("removes old ones for good when the cookbook is opened", async () => {
    clock = daysLater(31);
    await cookbooks.open(people.ann, "family-book");
    expect(await store.listDeletedRecipes("family-book")).toEqual([]);
  });

  it("lists the last deleted first", async () => {
    const other = await cookbooks.addRecipe(people.ann, "family-book", form);
    clock = daysLater(1);
    await cookbooks.deleteRecipe(people.ann, "family-book", other);
    const { deleted } = await cookbooks.listDeleted(people.ann, "family-book");
    expect(deleted.map(({ recipe }) => recipe.id)).toEqual([other, id]);
  });

  it("says when it was deleted or restored already", async () => {
    await expect(
      cookbooks.deleteRecipe(people.ann, "family-book", id),
    ).rejects.toEqual(failure("not-found", /recipe is not here/));
    await cookbooks.restoreRecipe(people.ann, "family-book", id);
    await expect(
      cookbooks.restoreRecipe(people.ann, "family-book", id),
    ).rejects.toEqual(failure("not-found"));
  });
});

describe("taking a cookbook out and putting it back (BOOK-8, BOOK-9)", () => {
  const nothing = "no file";
  const ownerOnly: [
    string,
    (who: Person | null, book: string) => Promise<unknown>,
  ][] = [
    ["see the page", (who, book) => cookbooks.openAsOwner(who, book)],
    ["plan a download", (who, book) => cookbooks.planDownload(who, book, true)],
    ["download", (who, book) => cookbooks.download(who, book, whole)],
    ["restore", (who, book) => cookbooks.restore(who, book, nothing)],
  ];

  describe.each(ownerOnly)("%s", (_, act) => {
    it.each([
      ["a member", "ben", "family-book", "not-allowed"],
      ["an outsider", "eve", "family-book", "not-found"],
      ["the host", "ann", "eve-book", "not-found"],
    ] as const)("%s may not", async (_who, who, book, kind) => {
      await expect(act(people[who], book)).rejects.toEqual(failure(kind));
    });

    it("a stranger may not", async () => {
      await expect(act(null, "ann-book")).rejects.toEqual(
        failure("not-signed-in"),
      );
    });
  });

  it("tells pages who is an owner", async () => {
    const as = (who: Person) => cookbooks.open(who, "family-book");
    expect((await as(people.ann)).isOwner).toBe(true);
    expect((await as(people.ben)).isOwner).toBe(false);
    expect((await cookbooks.openOwn(people.ben)).isOwner).toBe(true);
  });

  it("restores into another cookbook, credited to who restores", async () => {
    await cookbooks.addRecipe(people.ann, "family-book", form);
    const gone = { ...form, title: "Test gone" };
    const goneId = await cookbooks.addRecipe(people.ann, "family-book", gone);
    await cookbooks.deleteRecipe(people.ann, "family-book", goneId);
    const { name, file } = await cookbooks.download(
      people.ann,
      "family-book",
      whole,
    );
    expect(name).toBe("Test family");
    expect(file).not.toContain("Test gone");

    clock = later;
    await expect(
      cookbooks.restore(people.eve, "others-book", file),
    ).resolves.toEqual({ added: 1, skipped: 0, scans: [] });
    const { recipes } = await cookbooks.open(people.eve, "others-book");
    const original = await cookbooks.open(people.ann, "family-book");
    expect(recipes).toMatchObject([
      { addedBy: "eve", addedAt: later, version: 1, copiedFrom: null },
    ]);
    expect(recipes[0]!.content).toEqual(original.recipes[0]!.content);
  });

  it("adds what is missing, and changes nothing that is there", async () => {
    const id = await cookbooks.addRecipe(people.ann, "ann-book", form);
    const tea = { ...form, title: "Test tea" };
    await cookbooks.addRecipe(people.ann, "ann-book", tea);
    const { file } = await cookbooks.download(people.ann, "ann-book", whole);
    const again = await cookbooks.restore(people.ann, "ann-book", file);
    expect(again).toEqual({ added: 0, skipped: 2, scans: [] });

    const edited = { cookbookId: "ann-book", id, version: 1 };
    await cookbooks.editRecipe(people.ann, edited, { ...form, notes: "New" });
    const after = await cookbooks.restore(people.ann, "ann-book", file);
    expect(after).toEqual({ added: 1, skipped: 1, scans: [] });
    const kept = await cookbooks.findRecipe(people.ann, "ann-book", id);
    expect(kept.content.notes).toBe("New");
  });

  it("says where scans go, and which recipe each belongs to", async () => {
    const id = await cookbooks.addRecipe(people.ann, "ann-book", form);
    await store.addScan(photo);
    await store.attachScan("ann-book", id, photo.id);
    const download = (withScans: boolean) =>
      cookbooks.download(people.ann, "ann-book", { ...whole, withScans });
    const { file, scans } = await download(true);
    const path = "scans/recipe-1-1.jpg";
    expect(scans).toEqual([{ path, recipeId: id, scanId: photo.id }]);

    // Both for a recipe that is here already, and for a new one
    expect(await cookbooks.restore(people.ann, "ann-book", file)).toEqual({
      added: 0,
      skipped: 1,
      scans: [{ recipeId: id, path, isPhoto: false }],
    });
    const other = await cookbooks.restore(people.eve, "others-book", file);
    const { recipes } = await cookbooks.open(people.eve, "others-book");
    expect(other.scans).toEqual([
      { recipeId: recipes[0]!.id, path, isPhoto: false },
    ]);
    expect(recipes[0]!.scans).toEqual([]);

    await store.setPhoto("ann-book", id, { id: photo.id, smallId: photo.id });
    const withPhoto = await download(true);
    expect(
      (await cookbooks.restore(people.ann, "ann-book", withPhoto.file)).scans,
    ).toEqual([
      { recipeId: id, path: "photos/recipe-1.jpg", isPhoto: true },
      { recipeId: id, path, isPhoto: false },
    ]);

    const without = await download(false);
    expect(without.scans).toEqual([]);
    expect(without.file).not.toContain(path);
    expect(without.file).not.toContain("photos/");
  });

  it("comes in parts if it is large, and restores from them (BOOK-8, BOOK-9)", async () => {
    // Together larger than what can be restored at once
    const notes = "é".repeat(20_000);
    for (let i = 0; i < 60; i += 1) {
      const large = { ...form, title: `Test ${i}`, notes };
      await cookbooks.addRecipe(people.ann, "ann-book", large);
    }
    const { parts } = await cookbooks.planDownload(
      people.ann,
      "ann-book",
      true,
    );
    expect(parts).toHaveLength(2);
    let added = 0;
    for (const part of parts) {
      const { name, file } = await cookbooks.download(people.ann, "ann-book", {
        ...whole,
        part,
      });
      expect(name).toMatch(new RegExp(`, part ${part.number} of 2$`));
      const result = await cookbooks.restore(people.eve, "others-book", file);
      expect(result.skipped).toBe(0);
      added += result.added;
    }
    expect(added).toBe(60);
  });

  it("refuses a file that is too large", async () => {
    await expect(
      cookbooks.restore(people.ann, "ann-book", "é".repeat(2_000_001)),
    ).rejects.toEqual(failure("invalid-input", /too large/));
  });
});
