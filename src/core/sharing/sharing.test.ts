import { beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryDataStore } from "../../adapters/data/memory/memory-data-store";
import { addFamily, addPerson } from "../../../tests/people";
import type { Person } from "../accounts/person";
import { newSecret } from "../accounts/secrets";
import type { AppErrorKind } from "../errors";
import { recipeContentSchema } from "../recipes/recipe";
import { Sharing, type Shared } from "./sharing";

const now = new Date("2026-03-01T12:00:00.000Z");
const later = new Date("2026-05-01T12:00:00.000Z");

let store: MemoryDataStore;
let sharing: Sharing;
let people: Record<"ann" | "ben" | "eve", Person>;

beforeEach(async () => {
  store = new MemoryDataStore();
  sharing = new Sharing(store, () => now);
  people = {
    ann: await addPerson(store, "ann"),
    ben: await addPerson(store, "ben"),
    eve: await addPerson(store, "eve"),
  };
  // Ann owns a family with Ben. Eve is in another one.
  await addFamily(store, "family", people.ann, people.ben);
  await addFamily(store, "others", people.eve);
  for (const book of ["ann-book", "ben-book", "family-book", "others-book"]) {
    await addRecipe(book, "soup");
    await addRecipe(book, "cake");
  }
});

/** Adds a recipe with an id such as `soup-in-ann-book`. */
async function addRecipe(cookbookId: string, title: string): Promise<void> {
  await store.addRecipes([
    {
      id: `${title}-in-${cookbookId}`,
      cookbookId,
      content: recipeContentSchema.parse({ title }),
      addedBy: "secret-person-id",
      addedAt: now,
      changedBy: "secret-person-id",
      changedAt: now,
      version: 1,
      deletedAt: null,
      copiedFrom: null,
      scans: [],
      photo: null,
    },
  ]);
}

function failure(kind: AppErrorKind) {
  return expect.objectContaining({ name: "AppError", kind });
}

function titles(shared: Shared): string[] {
  return shared.kind === "recipe"
    ? [shared.recipe.content.title]
    : shared.recipes.map(({ content }) => content.title);
}

const soup = "soup-in-family-book";
const cake = "cake-in-family-book";

describe("who may share, and turn it off (SHR-5, SHR-6)", () => {
  const recipeOf = (book: string) => `soup-in-${book}`;
  const nobody = null;
  type Who = "ann" | "ben" | "eve" | null;

  it.each<[Who, string, AppErrorKind | "yes", AppErrorKind | "yes"]>([
    ["ann", "ann-book", "yes", "yes"],
    ["ann", "family-book", "yes", "yes"],
    ["ben", "family-book", "yes", "not-allowed"],
    ["eve", "family-book", "not-found", "not-found"],
    ["ann", "ben-book", "not-found", "not-found"],
    ["ben", "ann-book", "not-found", "not-found"],
    [nobody, "family-book", "not-signed-in", "not-signed-in"],
  ])("%s with %s: a recipe %s, all of it %s", async (who, book, one, whole) => {
    const actor = who && people[who];
    for (const [recipeId, expected] of [
      [recipeOf(book), one],
      [null, whole],
    ] as const) {
      const share = sharing.share(actor, book, recipeId);
      const stop = () => sharing.stop(actor, book, recipeId);
      if (expected === "yes") {
        await expect(share).resolves.toMatch(/^[\w-]{43}$/);
        await stop();
      } else {
        await expect(share).rejects.toEqual(failure(expected));
        await expect(stop()).rejects.toEqual(failure(expected));
      }
      expect(await store.listShareLinks(book)).toEqual([]);
    }
  });

  it("does not share a recipe through another cookbook", async () => {
    await expect(
      sharing.share(people.eve, "others-book", soup),
    ).rejects.toEqual(failure("not-found"));
    const secret = await sharing.share(people.ann, "family-book", soup);
    await sharing.stop(people.eve, "others-book", soup);
    expect(titles(await sharing.open(secret))).toEqual(["soup"]);
  });

  it("does not let a member stop the whole cookbook as if it were a recipe", async () => {
    const whole = await sharing.share(people.ann, "family-book", null);
    await sharing.stop(people.ben, "family-book", "family-book");
    expect((await sharing.open(whole)).kind).toBe("cookbook");
  });

  it("does not share a recipe that is not there, or all by mistake", async () => {
    for (const missing of ["", "missing"]) {
      await expect(
        sharing.share(people.ann, "family-book", missing),
      ).rejects.toEqual(failure("not-found"));
    }
  });

  it("shows the links only to people who may use them", async () => {
    const one = await sharing.share(people.ben, "family-book", soup);
    const whole = await sharing.share(people.ann, "family-book", null);
    const list = (who: Person | null) => sharing.list(who, "family-book");
    expect(await list(people.ann)).toMatchObject({
      isWholeShared: true,
      link: { secret: whole },
      recipes: [{ id: soup, secret: one }],
    });
    expect(await list(people.ben)).toMatchObject({
      isWholeShared: true,
      link: null,
      recipes: [{ id: soup, secret: one }],
    });
    const find = (who: Person | null, id: string) =>
      sharing.findLink(who, "family-book", id);
    expect(await find(people.ben, soup)).toMatchObject({ secret: one });
    expect(await find(people.ben, cake)).toBeNull();
    for (const [who, kind] of [
      [people.eve, "not-found"],
      [null, "not-signed-in"],
    ] as const) {
      await expect(list(who)).rejects.toEqual(failure(kind));
      await expect(find(who, soup)).rejects.toEqual(failure(kind));
    }
  });
});

describe("what a guest can read (SHR-5 to SHR-7)", () => {
  it("opens one recipe, and nothing else", async () => {
    const secret = await sharing.share(people.ben, "family-book", soup);
    const shared = await sharing.open(secret);
    expect(shared.kind).toBe("recipe");
    expect(titles(shared)).toEqual(["soup"]);
    expect((await sharing.openRecipe(secret, soup)).id).toBe(soup);
    for (const id of [cake, "soup-in-ann-book", ""]) {
      await expect(sharing.openRecipe(secret, id)).rejects.toEqual(
        failure("not-found"),
      );
    }
  });

  it("opens a whole cookbook, also with later recipes, but no other", async () => {
    const secret = await sharing.share(people.ann, "family-book", null);
    await addRecipe("family-book", "apple pie");
    const shared = await sharing.open(secret);
    expect(titles(shared)).toEqual(["apple pie", "cake", "soup"]);
    expect((await sharing.openRecipe(secret, cake)).content.title).toBe("cake");
    await expect(
      sharing.openRecipe(secret, "soup-in-ann-book"),
    ).rejects.toEqual(failure("not-found"));
  });

  it("does not tell who added a recipe", async () => {
    const one = await sharing.share(people.ann, "family-book", soup);
    const whole = await sharing.share(people.ann, "family-book", null);
    const seen = [
      await sharing.open(one),
      await sharing.open(whole),
      await sharing.openRecipe(whole, soup),
    ];
    expect(JSON.stringify(seen)).not.toMatch(/secret-person-id|ann/);
  });

  it("hides deleted recipes, until they are restored", async () => {
    const one = await sharing.share(people.ann, "family-book", soup);
    const whole = await sharing.share(people.ann, "family-book", null);
    await store.deleteRecipe("family-book", soup, now);
    await expect(sharing.open(one)).rejects.toEqual(failure("not-found"));
    await expect(sharing.openRecipe(whole, soup)).rejects.toEqual(
      failure("not-found"),
    );
    expect(titles(await sharing.open(whole))).toEqual(["cake"]);

    await store.restoreRecipe("family-book", soup);
    expect(titles(await sharing.open(one))).toEqual(["soup"]);
    await store.deleteRecipe("family-book", soup, now);
    await store.clearDeletedRecipes("family-book", later);
    expect(await store.findShareLink(one)).toBeNull();
  });

  it("can be turned off while the recipe is deleted", async () => {
    const secret = await sharing.share(people.ann, "family-book", soup);
    await sharing.share(people.ann, "family-book", cake);
    await store.deleteRecipe("family-book", soup, now);
    const listed = async () =>
      (await sharing.list(people.ben, "family-book")).recipes;
    expect(await listed()).toMatchObject([
      { id: cake, isDeleted: false },
      { id: soup, isDeleted: true, content: { title: "soup" } },
    ]);
    await sharing.stop(people.ben, "family-book", soup);
    expect(await listed()).toMatchObject([{ id: cake }]);
    await store.restoreRecipe("family-book", soup);
    await expect(sharing.open(secret)).rejects.toEqual(failure("not-found"));
  });

  it("stops at once when turned off, and later links are different", async () => {
    const first = await sharing.share(people.ann, "family-book", soup);
    expect(await sharing.share(people.ben, "family-book", soup)).toBe(first);
    const whole = await sharing.share(people.ann, "family-book", null);
    await sharing.stop(people.ben, "family-book", soup);
    await expect(sharing.open(first)).rejects.toEqual(failure("not-found"));
    expect((await sharing.open(whole)).kind).toBe("cookbook");
    const second = await sharing.share(people.ann, "family-book", soup);
    expect(second).not.toBe(first);
    await expect(sharing.open(first)).rejects.toEqual(failure("not-found"));
  });

  it("stops when the family is deleted", async () => {
    const secret = await sharing.share(people.ann, "family-book", null);
    await store.removeFamily("family");
    await expect(sharing.open(secret)).rejects.toEqual(failure("not-found"));
  });

  it("refuses made-up links, most without asking the database", async () => {
    const find = vi.spyOn(store, "findShareLink");
    for (const made of ["", "made-up", `${newSecret()}x`, "%".repeat(43)]) {
      await expect(sharing.open(made)).rejects.toEqual(failure("not-found"));
    }
    expect(find).not.toHaveBeenCalled();
    await expect(sharing.open(newSecret())).rejects.toEqual(
      failure("not-found"),
    );
  });
});

describe("showing scans to guests (SHR-8)", () => {
  const book = "family-book";
  const link = (recipeId: string | null) => ({ cookbookId: book, recipeId });
  const scan = {
    id: "scan",
    type: "image/jpeg",
    addedAt: now,
    hash: "",
  } as const;

  beforeEach(async () => {
    await store.addScan(scan);
    await store.attachScan(book, soup, "scan");
  });

  it("does so only while someone allows it", async () => {
    const one = await sharing.share(people.ben, book, soup);
    const whole = await sharing.share(people.ann, book, null);
    const scansSeen = async (secret: string) =>
      (await sharing.openRecipe(secret, soup)).scans;
    expect(await scansSeen(one)).toEqual([]);
    expect(await scansSeen(whole)).toEqual([]);

    await sharing.showScans(people.ben, link(soup), true);
    expect(await scansSeen(one)).toEqual([scan]);
    expect(await scansSeen(whole)).toEqual([]);
    expect(await sharing.open(one)).toMatchObject({
      recipe: { scans: [scan] },
    });

    await sharing.showScans(people.ben, link(soup), false);
    expect(await scansSeen(one)).toEqual([]);
  });

  it("does not hold back the photo of the dish (BOOK-11)", async () => {
    const photo = { id: "scan", smallId: "scan" };
    await store.setPhoto(book, soup, photo);
    const secret = await sharing.share(people.ben, book, soup);
    expect(await sharing.openRecipe(secret, soup)).toMatchObject({
      photo,
      scans: [],
    });
  });

  it("starts hidden again with a new link", async () => {
    await sharing.share(people.ann, book, soup);
    await sharing.showScans(people.ann, link(soup), true);
    await sharing.stop(people.ann, book, soup);
    const secret = await sharing.share(people.ann, book, soup);
    expect((await sharing.openRecipe(secret, soup)).scans).toEqual([]);
  });

  it("is decided by whoever may share the same", async () => {
    await sharing.share(people.ann, book, soup);
    await sharing.share(people.ann, book, null);
    for (const [who, recipeId, kind] of [
      [people.ben, null, "not-allowed"],
      [people.eve, soup, "not-found"],
      [null, soup, "not-signed-in"],
      [people.ann, cake, "not-found"],
    ] as const) {
      await expect(
        sharing.showScans(who, link(recipeId), true),
      ).rejects.toEqual(failure(kind));
    }
    const links = await store.listShareLinks(book);
    expect(links.map(({ showsScans }) => showsScans)).toEqual([false, false]);
  });
});
