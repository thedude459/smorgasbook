import { expect, it } from "vitest";
import { isInPart, splitForDownload } from "./download-parts";
import { recipeContentSchema, type Recipe } from "./recipe";
import type { Scan } from "./scan";

const now = new Date("2026-03-01T12:00:00.000Z");
const scan: Scan = {
  id: "scan",
  type: "image/jpeg",
  addedAt: now,
  hash: "hash",
};

function makeRecipe(id: string, scans = 0, notes = ""): Recipe {
  return {
    id,
    cookbookId: "book",
    content: recipeContentSchema.parse({ title: `Test ${id}`, notes }),
    scans: Array.from({ length: scans }, () => scan),
    photo: null,
    addedBy: "ann",
    addedAt: now,
    changedBy: "ann",
    changedAt: now,
    version: 1,
    deletedAt: null,
    copiedFrom: null,
  };
}

/** The ids in each part. */
function split(recipes: Recipe[], planned = recipes): string[][] {
  return splitForDownload(planned).map((part) =>
    recipes.filter((each) => isInPart(each, part)).map(({ id }) => id),
  );
}

it("keeps a cookbook in one piece if it is empty, or has few scans (BOOK-8)", () => {
  expect(splitForDownload([])).toEqual([
    { number: 1, count: 1, from: "", to: null },
  ]);
  const recipes = Array.from({ length: 10 }, (_, i) => makeRecipe(`${i}`, 20));
  expect(split(recipes)).toHaveLength(1);
});

it("splits many scans, and never the scans of one recipe (BOOK-8)", () => {
  const ids = ["k", "b", "a", "j", "c", "i", "d", "h", "e", "g", "f"];
  const recipes = ids.map((id) => makeRecipe(id, 19));
  const withPhoto = { ...recipes[0]!, photo: { id: "p", smallId: "s" } };
  const all = [withPhoto, ...recipes.slice(1)];
  // Ten times 19 fit, and the photo of "k" goes with it.
  const parts = split(all).map((part) => part.toSorted().join(""));
  expect(parts).toEqual(["abcdefghij", "k"]);
});

it("splits a long text, which could not be restored at once (BOOK-9)", () => {
  const long = "x".repeat(1_500_000);
  const recipes = ["a", "b", "c"].map((id) => makeRecipe(id, 0, long));
  expect(split(recipes)).toEqual([["a"], ["b"], ["c"]]);
});

it("misses no recipe when others come and go between two parts", () => {
  const before = ["b", "d", "f"].map((id) => makeRecipe(id, 150));
  // "d" began the second part.
  const after = ["a", "b", "c", "e", "f", "g"].map((id) => makeRecipe(id));
  expect(split(after, before)).toEqual([["a", "b", "c"], ["e"], ["f", "g"]]);
});
