import { beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryDataStore } from "../../adapters/data/memory/memory-data-store";
import { addFamily, addPerson } from "../../../tests/people";
import type { Person } from "../accounts/person";
import { AppError, type AppErrorKind } from "../errors";
import type { RecipeReader } from "../ports/recipe-reader";
import type { ScanStore } from "../ports/scan-store";
import type { FoundRecipe } from "./import";
import { Imports, type ImportRef } from "./imports";
import { toRecipeForm } from "./recipe-form";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const now = new Date("2026-03-01T12:00:00.000Z");
const book = "family-book";

/** A picture with nothing in it but a number to tell it apart. */
const photo = (number: number) =>
  new Uint8Array([
    // Start, a frame of 1 by 1 pixels, a scan and the end
    0xff,
    0xd8,
    0xff,
    0xc0,
    0,
    11,
    8,
    0,
    1,
    0,
    1,
    1,
    1,
    0x11,
    0,
    0xff,
    0xda,
    0,
    8,
    1,
    1,
    0,
    0,
    63,
    0,
    number,
    0xff,
    0xd9,
  ]);

const buns = {
  title: "Cardamom buns",
  fromPerson: "Rose",
  description: "",
  servings: "",
  prepTime: "",
  cookTime: "",
  ingredients: ["3 c. flour", "1 T. sugar"],
  steps: ["Bake till golden."],
  notes: "",
  language: "en",
  pages: [1],
  doubts: [
    {
      field: "ingredients",
      row: 1,
      otherReadings: ["2 c.\nflour"],
      page: 1,
      top: 40,
      bottom: 48,
      left: 5,
      right: 30,
    },
  ],
};
const soup = { ...buns, title: "Pea soup", pages: [2], doubts: [] };

let clock: Date;
let store: MemoryDataStore;
let files: Map<string, Uint8Array>;
let read: ReturnType<typeof vi.fn<RecipeReader["read"]>>;
let imports: Imports;
let people: Record<"ann" | "ben" | "eve", Person>;

beforeEach(async () => {
  clock = now;
  store = new MemoryDataStore();
  files = new Map();
  read = vi.fn<RecipeReader["read"]>();
  imports = importsWith({ read });
  people = {
    ann: await addPerson(store, "ann"),
    ben: await addPerson(store, "ben"),
    eve: await addPerson(store, "eve"),
  };
  // Ann owns a family with Ben. Eve is in another one.
  await addFamily(store, "family", people.ann, people.ben);
  await addFamily(store, "others", people.eve);
});

function importsWith(reader: RecipeReader | null): Imports {
  const scanStore: ScanStore = {
    save: async (id, file) => void files.set(id, file),
    read: async (id) => files.get(id) ?? null,
    delete: async (ids) => ids.forEach((id) => files.delete(id)),
    list: async () => [...files.keys()],
  };
  const rules = { reader, perDay: 2, timeLimitMs: 5 * MINUTE };
  return new Imports(store, scanStore, rules, () => clock);
}

function failure(kind: AppErrorKind, message = /./) {
  return expect.objectContaining({
    name: "AppError",
    kind,
    message: expect.stringMatching(message),
  });
}

/** Ben adds photos. */
async function add(count: number): Promise<ImportRef> {
  const id = await imports.start(people.ben, book);
  const ref = { cookbookId: book, id };
  for (let i = 0; i < count; i += 1) {
    await imports.setPage(people.ben, ref, i, photo(i + 1));
  }
  return ref;
}

/** Ben adds photos, and the model finds this on them. */
async function addRead(
  count: number,
  recipes: object[],
  unreadable: object[] = [],
): Promise<ImportRef> {
  const ref = await add(count);
  read.mockResolvedValueOnce(JSON.stringify({ recipes, unreadable }));
  await (
    await imports.read(people.ben, ref)
  )();
  return ref;
}

async function progressOf(ref: ImportRef) {
  return (await imports.open(people.ben, ref)).found.progress;
}

async function foundIn(ref: ImportRef): Promise<FoundRecipe[]> {
  const progress = await progressOf(ref);
  if (progress.kind !== "read") throw new Error(`It is ${progress.kind}.`);
  return progress.recipes;
}

function checked({ content }: FoundRecipe, changes = {}, answers = {}) {
  return { form: { ...toRecipeForm(content), ...changes }, answers };
}

describe("reading photos", () => {
  it("goes on after the person left, and saves nothing by itself (IMP-7)", async () => {
    const ref = await add(2);
    read.mockResolvedValueOnce(
      JSON.stringify({ recipes: [{ ...buns, pages: [1, 2] }], unreadable: [] }),
    );
    const work = await imports.read(people.ben, ref);
    expect(read).not.toHaveBeenCalled();
    expect(await progressOf(ref)).toMatchObject({ kind: "reading" });
    await work();

    expect(read.mock.calls[0]![0].pages.map((page) => page.at(-3))).toEqual([
      1, 2,
    ]);
    const { found } = await imports.open(people.ben, ref);
    const [front, back] = found.pages.map(({ id }) => id);
    expect(await foundIn(ref)).toMatchObject([
      {
        content: {
          title: "Cardamom buns",
          unsure: [
            {
              text: "3 c. flour",
              otherReadings: ["2 c. flour"],
              place: { scanId: front, top: 40, bottom: 48, left: 5, right: 30 },
            },
          ],
        },
        scanIds: [front, back],
        isSaved: false,
      },
    ]);
    expect(await store.listRecipes(book)).toEqual([]);
    expect(await imports.listWaiting(people.ben, book)).toEqual([found]);
  });

  it("loses no photo, also one that nothing was found on", async () => {
    const dark = { page: 2, problem: "too-dark" };
    const one = await addRead(2, [buns], [dark]);
    const { found } = await imports.open(people.ben, one);
    const ids = found.pages.map(({ id }) => id);
    expect((await foundIn(one))[0]!.scanIds).toEqual(ids);
    expect(found.progress).toMatchObject({
      unreadable: [{ scanId: ids[1], problem: "too-dark" }],
    });

    const three = await addRead(4, [buns, { ...soup, pages: [3] }], [dark]);
    const recipes = await foundIn(three);
    expect(recipes.map(({ content }) => content.title)).toEqual([
      "Cardamom buns",
      "Pea soup",
      "",
      "",
    ]);
    const { pages, progress } = (await imports.open(people.ben, three)).found;
    expect(recipes.map(({ scanIds }) => scanIds)).toEqual(
      [0, 2, 1, 3].map((place) => [pages[place]!.id]),
    );
    expect(progress).toMatchObject({
      unreadable: [{ problem: "too-dark" }, { problem: "other" }],
    });
  });

  it("keeps everything when it fails, to try again (IMP-8)", async () => {
    const ref = await add(1);
    read.mockRejectedValueOnce(
      new AppError("service-unavailable", "The service is busy."),
    );
    await (
      await imports.read(people.ben, ref)
    )();
    expect(await progressOf(ref)).toEqual({
      kind: "failed",
      message: "The service is busy.",
    });
    // A better photo, in place of the first
    await imports.setPage(people.ben, ref, 0, photo(9));
    read.mockResolvedValueOnce(
      JSON.stringify({ recipes: [buns], unreadable: [] }),
    );
    await (
      await imports.read(people.ben, ref)
    )();
    expect(await foundIn(ref)).toHaveLength(1);
    expect(read.mock.lastCall![0].pages[0]!.at(-3)).toBe(9);
  });

  it("tells the log about a bug, and the person nothing of it", async () => {
    const ref = await add(1);
    read.mockRejectedValueOnce(new Error("secret detail"));
    const work = await imports.read(people.ben, ref);
    await expect(work()).rejects.toThrow("secret detail");
    expect(await progressOf(ref)).toMatchObject({
      kind: "failed",
      message: expect.not.stringContaining("secret") as string,
    });
  });

  it("can be tried again if the server stopped meanwhile (IMP-8)", async () => {
    const ref = await add(1);
    const lost = await imports.read(people.ben, ref);
    await expect(imports.read(people.ben, ref)).rejects.toEqual(
      failure("changed-by-someone-else"),
    );
    clock = new Date(now.getTime() + 6 * MINUTE);
    expect(await progressOf(ref)).toMatchObject({ kind: "failed" });
    expect(await imports.listWaiting(people.ben, book)).toMatchObject([
      { progress: { kind: "failed" } },
    ]);
    const again = await imports.read(people.ben, ref);
    // The first one answers after all, which must not disturb the second.
    read.mockResolvedValue(JSON.stringify({ recipes: [], unreadable: [] }));
    await lost();
    expect(await progressOf(ref)).toMatchObject({ kind: "reading" });
    await again();
    expect(await progressOf(ref)).toMatchObject({ kind: "read", recipes: [] });
  });

  it("allows only so many a day for each person (HOST-8)", async () => {
    for (let i = 0; i < 2; i += 1) await imports.read(people.ben, await add(1));
    const ref = await add(1);
    await expect(imports.read(people.ben, ref)).rejects.toEqual(
      failure("limit-reached", /2 times a day/),
    );
    clock = new Date(now.getTime() + 25 * HOUR);
    await imports.read(people.ben, ref);
  });

  it("refuses more than an AI service takes (QUA-4)", async () => {
    const ref = await add(6);
    for (const id of files.keys()) files.set(id, new Uint8Array(4_000_000));
    await (
      await imports.read(people.ben, ref)
    )();
    expect(read).not.toHaveBeenCalled();
    expect(await progressOf(ref)).toMatchObject({
      message: expect.stringMatching(/too large together/) as string,
    });
  });

  it("reads only the photos that the person chose last", async () => {
    const ref = await add(3);
    await imports.read(people.ben, ref, 2);
    expect((await imports.open(people.ben, ref)).found.pages).toHaveLength(2);
    for (const count of [0, 4, NaN]) {
      const other = await add(3);
      await expect(imports.read(people.ann, other, count)).rejects.toEqual(
        failure("not-found"),
      );
      await expect(
        imports.writeByHand(people.ben, other, count),
      ).rejects.toEqual(failure("invalid-input", /choose a photo/));
    }
  });
});

describe("adding photos", () => {
  it("takes only photos, one after the other, and at most ten", async () => {
    const ref = await add(1);
    const pdf = Buffer.from("%PDF-1.7 made up");
    const set = (position: number, file: Uint8Array = photo(1)) =>
      imports.setPage(people.ben, ref, position, file);
    await expect(set(1, pdf)).rejects.toEqual(failure("invalid-input", /PDF/));
    await expect(set(1, Buffer.from("no picture"))).rejects.toEqual(
      failure("invalid-input"),
    );
    await expect(set(2)).rejects.toEqual(failure("changed-by-someone-else"));
    for (const wrong of [10, -1, 0.5, NaN]) {
      await expect(set(wrong)).rejects.toEqual(failure("limit-reached"));
    }
    expect((await imports.open(people.ben, ref)).found.pages).toHaveLength(1);
  });

  it("never replaces the photos of what was read", async () => {
    const ref = await addRead(1, [buns]);
    const refused = failure("changed-by-someone-else");
    await expect(imports.setPage(people.ben, ref, 0, photo(2))).rejects.toEqual(
      refused,
    );
    await expect(imports.read(people.ben, ref)).rejects.toEqual(refused);
    await expect(imports.writeByHand(people.ben, ref)).rejects.toEqual(refused);
  });

  it("lets only so many wait, and forgets those without a photo", async () => {
    for (let i = 0; i < 50; i += 1) await imports.start(people.ben, book);
    await expect(imports.start(people.ben, book)).rejects.toEqual(
      failure("limit-reached"),
    );
    expect(await imports.listWaiting(people.ben, book)).toEqual([]);
    await imports.start(people.ann, book);
    clock = new Date(now.getTime() + 2 * HOUR);
    await imports.start(people.ben, book);
    expect(await store.listImports("ben")).toHaveLength(1);
  });
});

describe("writing by hand, beside the photos (IMP-9)", () => {
  it("works without any AI model", async () => {
    imports = importsWith(null);
    expect(imports.canRead).toBe(false);
    const ref = await add(2);
    await expect(imports.read(people.ben, ref)).rejects.toEqual(
      failure("not-found"),
    );
    await imports.writeByHand(people.ben, ref);
    const [found] = await foundIn(ref);
    await expect(
      imports.save(people.ben, ref, found!.id, checked(found!)),
    ).rejects.toEqual(failure("invalid-input", /title/));
    const typed = checked(found!, { title: "Test soup" });
    await imports.save(people.ben, ref, found!.id, typed);
    const [saved] = await store.listRecipes(book);
    expect(saved).toMatchObject({
      content: { title: "Test soup" },
      addedBy: "ben",
    });
    expect(saved!.scans).toHaveLength(2);
  });
});

describe("checking and saving", () => {
  it("saves it with its photos, and what was not checked marked (IMP-6)", async () => {
    const ref = await addRead(1, [buns]);
    const { found } = await imports.open(people.ben, ref);
    const [recipe] = await foundIn(ref);
    const result = await imports.save(
      people.ben,
      ref,
      recipe!.id,
      checked(recipe!, { title: "Rose's buns" }),
    );
    expect(result).toEqual({ othersWait: false });
    const saved = await store.findRecipe(book, recipe!.id);
    expect(saved!.scans).toEqual(found.pages);
    expect(saved!.content.title).toBe("Rose's buns");
    expect(saved!.content.unsure).toEqual(recipe!.content.unsure);
    await expect(imports.open(people.ben, ref)).rejects.toEqual(
      failure("not-found"),
    );
  });

  it("saves several one by one, each with its own photos (IMP-4)", async () => {
    const ref = await addRead(2, [buns, soup]);
    const { pages } = (await imports.open(people.ben, ref)).found;
    const [first, second] = await foundIn(ref);
    const save = (one: FoundRecipe) =>
      imports.save(people.ben, ref, one.id, checked(one, {}, { 0: "right" }));
    expect(await save(first!)).toEqual({ othersWait: true });
    await expect(save(first!)).rejects.toEqual(failure("not-found"));
    expect(await imports.listWaiting(people.ben, book)).toHaveLength(1);
    expect(await save(second!)).toEqual({ othersWait: false });
    const saved = await store.findRecipe(book, first!.id);
    expect(saved!.content.unsure).toEqual([]);
    expect(saved!.scans).toEqual([pages[0]]);
    expect((await store.findRecipe(book, second!.id))!.scans).toEqual([
      pages[1],
    ]);
  });

  it("joins those that are one recipe", async () => {
    const ref = await addRead(2, [buns, soup]);
    const [first, second] = await foundIn(ref);
    const join = (...ids: string[]) => imports.join(people.ben, ref, ids);
    await expect(join(first!.id, first!.id)).rejects.toEqual(
      failure("invalid-input"),
    );
    await expect(join("unknown", first!.id)).rejects.toEqual(
      failure("not-found"),
    );
    await join(second!.id, first!.id);
    const [joined, ...others] = await foundIn(ref);
    expect(others).toEqual([]);
    expect(joined).toMatchObject({
      id: first!.id,
      scanIds: [...first!.scanIds, ...second!.scanIds],
    });
    expect(joined!.content.steps).toHaveLength(2);
  });

  it("leaves out what is not wanted", async () => {
    const ref = await addRead(2, [buns, soup]);
    const [first, second] = await foundIn(ref);
    const leaveOut = (id: string) => imports.leaveOut(people.ben, ref, id);
    expect(await leaveOut(first!.id)).toEqual({ othersWait: true });
    expect(await foundIn(ref)).toEqual([second]);
    expect(await leaveOut(second!.id)).toEqual({ othersWait: false });
    expect(await store.listImports("ben")).toEqual([]);
  });

  it("does not go over the limit of a cookbook (BOOK-16)", async () => {
    const ref = await addRead(1, [buns]);
    const [recipe] = await foundIn(ref);
    vi.spyOn(store, "countRecipes").mockResolvedValue(5_000);
    await expect(
      imports.save(people.ben, ref, recipe!.id, checked(recipe!)),
    ).rejects.toEqual(failure("limit-reached"));
    expect(await foundIn(ref)).toEqual([recipe]);
  });
});

describe("who may see an import (IMP-7)", () => {
  let ref: ImportRef;
  let recipe: FoundRecipe;
  let scanId: string;

  beforeEach(async () => {
    ref = await addRead(2, [buns, soup]);
    recipe = (await foundIn(ref))[0]!;
    scanId = recipe.scanIds[0]!;
  });

  const everyWay: [string, (who: Person | null) => Promise<unknown>][] = [
    ["open", (who) => imports.open(who, ref)],
    ["see a photo", (who) => imports.openPage(who, ref, scanId)],
    ["change a photo", (who) => imports.setPage(who, ref, 0, photo(3))],
    ["read", (who) => imports.read(who, ref)],
    ["write by hand", (who) => imports.writeByHand(who, ref)],
    ["save", (who) => imports.save(who, ref, recipe.id, checked(recipe))],
    ["join", (who) => imports.join(who, ref, [recipe.id, "x"])],
    ["leave out", (who) => imports.leaveOut(who, ref, recipe.id)],
    ["remove", (who) => imports.remove(who, ref)],
  ];

  it.each(everyWay)("lets nobody else %s it", async (_, act) => {
    const before = await store.findImport(ref.id);
    await expect(act(null)).rejects.toEqual(failure("not-signed-in"));
    // Ann owns the family that Ben is in.
    await expect(act(people.ann)).rejects.toEqual(failure("not-found"));
    await expect(act(people.eve)).rejects.toEqual(failure("not-found"));
    expect(await store.findImport(ref.id)).toEqual(before);
  });

  it("shows a photo to the person who added it", async () => {
    const page = await imports.openPage(people.ben, ref, scanId);
    expect(page.type).toBe("image/jpeg");
    await expect(imports.openPage(people.ben, ref, "another")).rejects.toEqual(
      failure("not-found"),
    );
  });

  it("asks for the cookbook that it is in", async () => {
    const wrong = { ...ref, cookbookId: "ben-book" };
    await expect(imports.open(people.ben, wrong)).rejects.toEqual(
      failure("not-found"),
    );
  });

  it("is listed for nobody else, and ends with leaving the family", async () => {
    expect(await imports.listWaiting(people.ann, book)).toEqual([]);
    await expect(imports.listWaiting(people.eve, book)).rejects.toEqual(
      failure("not-found"),
    );
    await expect(imports.start(people.eve, book)).rejects.toEqual(
      failure("not-found"),
    );
    await store.removeFamilyMember("family", "ben");
    await expect(imports.open(people.ben, ref)).rejects.toEqual(
      failure("not-found"),
    );
  });

  it("can be removed with its photos", async () => {
    await imports.remove(people.ben, ref);
    expect(await store.listImports("ben")).toEqual([]);
  });
});
