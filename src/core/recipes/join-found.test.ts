import { expect, it } from "vitest";
import type { FoundRecipe } from "./import";
import { joinFound } from "./join-found";
import { recipeContentSchema } from "./recipe";

const front: FoundRecipe = {
  id: "front",
  scanIds: ["1"],
  isSaved: false,
  content: recipeContentSchema.parse({
    title: "Buns",
    ingredients: ["1 c. milk"],
    steps: ["Mix."],
    notes: "From 1952",
    language: "en",
  }),
};
const back: FoundRecipe = {
  id: "back",
  scanIds: ["2", "1"],
  isSaved: false,
  content: recipeContentSchema.parse({
    title: "Rose's buns",
    fromPerson: "Rose",
    steps: ["Bake."],
    notes: "Good with coffee",
    unsure: [
      {
        field: "title",
        text: "Rose's buns",
        otherReadings: ["Rosa's buns"],
        place: null,
      },
      { field: "steps", text: "Bake.", otherReadings: ["Beat."], place: null },
    ],
  }),
};

it("keeps every word of both sides of a card (IMP-3)", () => {
  const { content, ...joined } = joinFound(front, back);
  expect(joined).toEqual({
    id: "front",
    scanIds: ["1", "2"],
    isSaved: false,
  });
  expect(content).toMatchObject({
    title: "Buns",
    fromPerson: "Rose",
    ingredients: ["1 c. milk"],
    steps: ["Mix.", "Bake."],
    notes: "From 1952\n\nRose's buns\n\nGood with coffee",
    language: "en",
  });
});

it("keeps what was hard to read marked, where it is now (IMP-6)", () => {
  const { unsure, notes } = joinFound(front, back).content;
  expect(unsure).toEqual([
    {
      field: "notes",
      text: notes,
      otherReadings: ["From 1952\n\nRosa's buns\n\nGood with coffee"],
      place: null,
    },
    back.content.unsure[1],
  ]);
});
