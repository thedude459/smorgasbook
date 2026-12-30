import { describe, expect, it } from "vitest";
import { findPersonOf, groupByPerson } from "./people";
import { recipeContentSchema } from "./recipe";

const recipes = ["Nana Test", "", "Uncle Test", " uncle test "].map(
  (fromPerson, index) => ({
    id: `r${index}`,
    content: recipeContentSchema.parse({ title: "Test soup", fromPerson }),
  }),
);
const [nanas, nobodys, uncles, unclesToo] = recipes;

describe("who recipes come from", () => {
  it("puts those with the most recipes first, whatever the capitals", () => {
    expect(groupByPerson(recipes)).toEqual([
      { name: "Uncle Test", recipes: [uncles, unclesToo] },
      { name: "Nana Test", recipes: [nanas] },
    ]);
  });

  it("finds a person by any of their recipes (BOOK-18)", () => {
    expect(findPersonOf(recipes, unclesToo!.id)?.name).toBe("Uncle Test");
    expect(findPersonOf(recipes, nobodys!.id)).toBeUndefined();
    expect(findPersonOf(recipes, "Uncle Test")).toBeUndefined();
  });
});
