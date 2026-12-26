import { describe, expect, it } from "vitest";
import { recipeContentSchema } from "./recipe";
import { suggestFrom } from "./suggestions";

const recipe = (ingredients: string[], fromPerson = "") =>
  recipeContentSchema.parse({ title: "Test", ingredients, fromPerson });

describe("what a form offers (BOOK-13)", () => {
  it.each([
    ["1 ½ cups rye flour, sifted", "rye flour"],
    ["2 1/2 dl vetemjöl", "vetemjöl"],
    ["½ onion", "onion"],
    ["a pinch of saffron", "saffron"],
    ["250 g quark (or skyr)", "quark"],
    ["Lingonberry jam", "Lingonberry jam"],
    ["2 large eggs", "large eggs"],
    ["grams crackers", "crackers"],
  ])("finds the ingredient in %j", (line, name) => {
    expect(suggestFrom([recipe([line])]).ingredients[0]).toBe(name);
  });

  it("offers what the cookbook uses most, then common ingredients", () => {
    const { ingredients } = suggestFrom([
      recipe(["# Dough", "1 cup spelt", "enough of whatever flour you have"]),
      recipe(["2 cups Skyr", "Butter"]),
      recipe(["skyr"]),
    ]);
    expect(ingredients.slice(0, 3)).toEqual(["Skyr", "spelt", "Butter"]);
    expect(ingredients).toContain("buttermilk");
    expect(ingredients.join()).not.toMatch(/Dough|whatever/);
  });

  it("offers each person once", () => {
    const names = ["Aunt Test", "", "Grandma Test", "Grandma Test"];
    const { people } = suggestFrom(names.map((name) => recipe([], name)));
    expect(people).toEqual(["Grandma Test", "Aunt Test"]);
  });

  it("stays small in a large cookbook", () => {
    const many = Array.from({ length: 5_000 }, (_, i) =>
      recipe([`test ${"abcdefghij"[i % 10]}${i}x`], `Person ${i}`),
    );
    const { people, ingredients } = suggestFrom(many);
    expect(people).toHaveLength(50);
    expect(ingredients).toHaveLength(400);
  });
});
