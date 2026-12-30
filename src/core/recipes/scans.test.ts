import { beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryDataStore } from "../../adapters/data/memory/memory-data-store";
import { addFamily, addPerson } from "../../../tests/people";
import type { Person } from "../accounts/person";
import type { AppErrorKind } from "../errors";
import type { ScanStore } from "../ports/scan-store";
import { Sharing } from "../sharing/sharing";
import { Cookbooks } from "./cookbooks";
import { toRecipeForm } from "./recipe-form";
import { recipeContentSchema } from "./recipe";
import { Scans } from "./scans";

const HOUR = 60 * 60_000;
const now = new Date("2026-03-01T12:00:00.000Z");
const pdf = Buffer.from("%PDF-1.7 made up");
const form = toRecipeForm(recipeContentSchema.parse({ title: "Test soup" }));

let clock: Date;
let store: MemoryDataStore;
let files: Map<string, Uint8Array>;
let scanStore: ScanStore;
let scans: Scans;
let cookbooks: Cookbooks;
let people: Record<"ann" | "ben" | "eve", Person>;
let recipe: { cookbookId: string; id: string };

beforeEach(async () => {
  clock = now;
  store = new MemoryDataStore();
  files = new Map();
  scanStore = {
    save: async (id, file) => void files.set(id, file),
    read: async (id) => files.get(id) ?? null,
    delete: async (ids) => ids.forEach((id) => files.delete(id)),
    list: async () => [...files.keys()],
  };
  scans = new Scans(store, scanStore, () => clock);
  cookbooks = new Cookbooks(store, () => clock);
  people = {
    ann: await addPerson(store, "ann"),
    ben: await addPerson(store, "ben"),
    eve: await addPerson(store, "eve"),
  };
  // Ann owns a family with Ben. Eve is in another one.
  await addFamily(store, "family", people.ann, people.ben);
  await addFamily(store, "others", people.eve);
  const cookbookId = "family-book";
  const id = await cookbooks.addRecipe(people.ann, cookbookId, form);
  recipe = { cookbookId, id };
});

function failure(kind: AppErrorKind, message = /./) {
  return expect.objectContaining({
    name: "AppError",
    kind,
    message: expect.stringMatching(message),
  });
}

async function scanIds(of = recipe): Promise<string[]> {
  const found = await store.findRecipe(of.cookbookId, of.id);
  return found!.scans.map(({ id }) => id);
}

/** Lets the time pass in which a new file may wait for its recipe. */
function wait(): void {
  clock = new Date(clock.getTime() + 2 * HOUR);
}

describe("scans of the original (BOOK-6, IMP-9)", () => {
  it("can be added, seen and removed by everyone in the family", async () => {
    await scans.add(people.ben, recipe, pdf);
    const [id] = await scanIds();
    const { type, read } = await scans.open(people.ann, recipe, id!);
    expect(type).toBe("application/pdf");
    expect(await read()).toEqual(pdf);
    await scans.remove(people.ann, recipe, id!);
    await expect(scans.open(people.ben, recipe, id!)).rejects.toEqual(
      failure("not-found"),
    );
  });

  it("stay closed to everyone else, whatever they do", async () => {
    await scans.add(people.ann, recipe, pdf);
    const [id] = await scanIds();
    for (const [who, kind] of [
      [people.eve, "not-found"],
      [null, "not-signed-in"],
    ] as const) {
      for (const attempt of [
        () => scans.add(who, recipe, pdf),
        () => scans.open(who, recipe, id!),
        () => scans.remove(who, recipe, id!),
      ]) {
        await expect(attempt()).rejects.toEqual(failure(kind));
      }
    }
    expect(await scanIds()).toEqual([id]);
    expect(files.size).toBe(1);
  });

  it("open only through a recipe that has them", async () => {
    await scans.add(people.ann, recipe, pdf);
    const [id] = await scanIds();
    const own = await cookbooks.addRecipe(people.eve, "eve-book", form);
    const eves = { cookbookId: "eve-book", id: own };
    for (const attempt of [
      () => scans.open(people.eve, eves, id!),
      () => scans.remove(people.eve, eves, id!),
      () => scans.open(people.eve, { ...recipe, cookbookId: "eve-book" }, id!),
    ]) {
      await expect(attempt()).rejects.toEqual(failure("not-found"));
    }
    await cookbooks.deleteRecipe(people.ann, recipe.cookbookId, recipe.id);
    await expect(scans.open(people.ann, recipe, id!)).rejects.toEqual(
      failure("not-found"),
    );
  });

  it("say so when the file itself is missing", async () => {
    await scans.add(people.ann, recipe, pdf);
    files.clear();
    const { read } = await scans.open(
      people.ann,
      recipe,
      (await scanIds())[0]!,
    );
    await expect(read()).rejects.toEqual(failure("not-found"));
  });

  it("are added only once to the same recipe, also when it is full", async () => {
    for (let i = 0; i < 20; i += 1) {
      await scans.add(people.ann, recipe, Buffer.from(`%PDF-1.7 ${i}`));
    }
    const before = await scanIds();
    await scans.add(people.ann, recipe, Buffer.from("%PDF-1.7 3"));
    expect(await scanIds()).toEqual(before);
    const cookbookId = "ann-book";
    const other = await cookbooks.addRecipe(people.ann, cookbookId, form);
    await scans.add(
      people.ann,
      { cookbookId, id: other },
      Buffer.from("%PDF-1.7 3"),
    );
    expect(files.size).toBe(21);
  });

  it("are refused if they are something else, keeping nothing", async () => {
    await expect(
      scans.add(people.ann, recipe, Buffer.from("<html>")),
    ).rejects.toEqual(failure("invalid-input"));
    expect(files.size).toBe(0);
  });
});

describe("limits on scans (BOOK-17)", () => {
  it("allows 20 with a recipe", async () => {
    for (let i = 0; i < 20; i += 1) {
      await scans.add(people.ann, recipe, Buffer.from(`%PDF-1.7 ${i}`));
    }
    await expect(scans.add(people.ann, recipe, pdf)).rejects.toEqual(
      failure("limit-reached", /20/),
    );
    expect(files.size).toBe(20);
  });

  it("allows each person 1,000 a day, also if they remove some", async () => {
    const tomorrow = new Date(now.getTime() + 24 * HOUR);
    for (let i = 0; i < 1_000; i += 1) {
      await store.countUp("scans:ann", now, tomorrow);
    }
    await expect(scans.add(people.ann, recipe, pdf)).rejects.toEqual(
      failure("limit-reached", /1,000/),
    );
    await scans.add(people.ben, recipe, pdf);
    clock = new Date(tomorrow.getTime() + 1);
    await scans.add(people.ann, recipe, Buffer.from("%PDF-1.7 other"));
    expect(files.size).toBe(2);
  });
});

describe("guests and scans (SHR-8)", () => {
  it("see them only if the link shows them, and covers the recipe", async () => {
    const sharing = new Sharing(store, () => clock);
    await scans.add(people.ann, recipe, pdf);
    const [id] = await scanIds();
    const { cookbookId, id: recipeId } = recipe;
    const secret = await sharing.share(people.ann, cookbookId, recipeId);
    const open = (of = recipeId) => scans.openShared(secret, of, id!);
    await expect(open()).rejects.toEqual(failure("not-found"));

    const link = { cookbookId, recipeId };
    await sharing.showScans(people.ann, link, true);
    expect(await (await open()).read()).toEqual(pdf);
    const other = await cookbooks.copyRecipe(
      people.ann,
      recipe,
      recipe.cookbookId,
    );
    await expect(open(other)).rejects.toEqual(failure("not-found"));
    await expect(scans.openShared(secret, recipeId, "another")).rejects.toEqual(
      failure("not-found"),
    );

    await cookbooks.deleteRecipe(people.ann, cookbookId, recipeId);
    await expect(open()).rejects.toEqual(failure("not-found"));
    await cookbooks.restoreRecipe(people.ann, cookbookId, recipeId);
    await sharing.stop(people.ann, cookbookId, recipeId);
    await expect(open()).rejects.toEqual(failure("not-found"));
  });
});

describe("cleaning up files", () => {
  it("deletes a file once no recipe has the scan (SHR-3)", async () => {
    await scans.add(people.ann, recipe, pdf);
    const [id] = await scanIds();
    const to = "ann-book";
    const copy = {
      cookbookId: to,
      id: await cookbooks.copyRecipe(people.ann, recipe, to),
    };
    await scans.remove(people.ann, recipe, id!);
    wait();
    await scans.clean();
    expect(await (await scans.open(people.ann, copy, id!)).read()).toEqual(pdf);
    await scans.remove(people.ann, copy, id!);
    await scans.clean();
    expect(files.size).toBe(0);
  });

  it("spares a file that is only just being added", async () => {
    await scans.add(people.ann, recipe, pdf);
    await scans.remove(people.ann, recipe, (await scanIds())[0]!);
    await scans.clean();
    expect(files.size).toBe(1);
  });

  it("finds files whose recipe was deleted while they were sent", async () => {
    vi.spyOn(scanStore, "save").mockImplementationOnce(async (id, file) => {
      files.set(id, file);
      await store.deleteRecipe(recipe.cookbookId, recipe.id, now);
    });
    await expect(scans.add(people.ann, recipe, pdf)).rejects.toEqual(
      failure("not-found"),
    );
    expect(files.size).toBe(1);
    wait();
    await scans.clean();
    expect(files.size).toBe(0);
  });

  it("tries again if the files could not be deleted", async () => {
    await scans.add(people.ann, recipe, pdf);
    await scans.remove(people.ann, recipe, (await scanIds())[0]!);
    wait();
    vi.spyOn(scanStore, "delete").mockRejectedValueOnce(new Error("Offline"));
    await expect(scans.clean()).rejects.toThrow("Offline");
    expect(files.size).toBe(1);
    await scans.clean();
    expect(files.size).toBe(0);
  });
});

describe("the photo of the dish (BOOK-11)", () => {
  /** The smallest thing that passes for a JPEG, with a note in it. */
  const jpeg = (content: number, note: number[] = []) =>
    Buffer.from([
      ...[0xff, 0xd8, ...note, 0xff, 0xda, 0, 2, content, 0xff, 0xd9],
    ]);
  const note = [0xff, 0xe1, 0, 3, 7];
  const upload = { photo: jpeg(1, note), small: jpeg(2, note) };
  const photoOf = async (of = recipe) =>
    (await store.findRecipe(of.cookbookId, of.id))!.photo;

  it("can be added, seen and removed by everyone in the family", async () => {
    await scans.setPhoto(people.ben, recipe, upload);
    const { id, smallId } = (await photoOf())!;
    const read = async (file: string) => {
      const found = await scans.open(people.ann, recipe, file);
      expect(found.type).toBe("image/jpeg");
      return found.read();
    };
    // Without the notes
    expect(await read(id)).toEqual(jpeg(1));
    expect(await read(smallId)).toEqual(jpeg(2));
    expect(await scanIds()).toEqual([]);
    await scans.removePhoto(people.ann, recipe);
    expect(await photoOf()).toBeNull();
    for (const file of [id, smallId]) {
      await expect(scans.open(people.ann, recipe, file)).rejects.toEqual(
        failure("not-found"),
      );
    }
  });

  it("stays closed to everyone else, whatever they do", async () => {
    await scans.setPhoto(people.ann, recipe, upload);
    const photo = (await photoOf())!;
    for (const [who, kind] of [
      [people.eve, "not-found"],
      [null, "not-signed-in"],
    ] as const) {
      for (const attempt of [
        () => scans.setPhoto(who, recipe, upload),
        () => scans.removePhoto(who, recipe),
        () => scans.open(who, recipe, photo.id),
        () => scans.open(who, recipe, photo.smallId),
      ]) {
        await expect(attempt()).rejects.toEqual(failure(kind));
      }
    }
    expect(await photoOf()).toEqual(photo);
    expect(files.size).toBe(2);
  });

  it("shows to guests, while the original does not (SHR-8)", async () => {
    await scans.setPhoto(people.ann, recipe, upload);
    await scans.add(people.ann, recipe, pdf);
    const { cookbookId, id } = recipe;
    const sharing = new Sharing(store, () => clock);
    const secret = await sharing.share(people.ann, cookbookId, id);
    const { id: photo, smallId } = (await photoOf())!;
    for (const file of [photo, smallId]) {
      const found = await scans.openShared(secret, id, file);
      expect(found.type).toBe("image/jpeg");
    }
    const [scan] = await scanIds();
    await expect(scans.openShared(secret, id, scan!)).rejects.toEqual(
      failure("not-found"),
    );
    await sharing.stop(people.ann, cookbookId, id);
    await expect(scans.openShared(secret, id, photo)).rejects.toEqual(
      failure("not-found"),
    );
  });

  it("takes the place of an earlier one, unless restoring", async () => {
    await scans.setPhoto(people.ann, recipe, upload, true);
    const first = await photoOf();
    expect(first).not.toBeNull();
    await scans.setPhoto(people.ann, recipe, upload, true);
    expect(await photoOf()).toEqual(first);
    await scans.setPhoto(people.ann, recipe, upload);
    expect(await photoOf()).not.toEqual(first);
    wait();
    await scans.clean();
    expect(files.size).toBe(2);
    expect(files.has((await photoOf())!.id)).toBe(true);
  });

  it("is refused if it is something else or too large", async () => {
    const large = Buffer.alloc(3_000_001, jpeg(1));
    for (const wrong of [
      { ...upload, photo: pdf },
      { ...upload, small: pdf },
      { ...upload, photo: large },
      { ...upload, small: large.subarray(0, 200_001) },
    ]) {
      await expect(scans.setPhoto(people.ann, recipe, wrong)).rejects.toEqual(
        failure("invalid-input"),
      );
    }
    expect(files.size).toBe(0);
  });

  it("cannot be given to a recipe that is deleted", async () => {
    vi.spyOn(store, "setPhoto").mockResolvedValue(false);
    for (const attempt of [
      () => scans.setPhoto(people.ann, recipe, upload),
      () => scans.removePhoto(people.ann, recipe),
    ]) {
      await expect(attempt()).rejects.toEqual(failure("not-found"));
    }
  });
});
