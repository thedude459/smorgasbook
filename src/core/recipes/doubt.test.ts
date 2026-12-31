import { expect, it } from "vitest";
import { doubtSchema, settleDoubts, type Doubt } from "./doubt";
import { recipeContentSchema } from "./recipe";

const flour: Doubt = {
  field: "ingredients",
  text: "3 c. flour",
  otherReadings: ["2 c. flour", "8 c. flour"],
  place: null,
};
const title: Doubt = {
  field: "title",
  text: "Buns",
  otherReadings: ["Bums"],
  place: null,
};
const content = recipeContentSchema.parse({
  title: "Buns",
  ingredients: ["1 c. milk", "3 c. flour"],
});

function settle(answers: Record<number, string>, changed = {}) {
  return settleDoubts({ ...content, ...changed }, [flour, title], answers);
}

it("keeps what nobody has checked marked, also if they save (IMP-6)", () => {
  expect(settle({}).unsure).toEqual([flour, title]);
  expect(settle({ 0: "other", 1: "" }).unsure).toEqual([flour, title]);
  expect(settle({ 0: "9" }).unsure).toEqual([flour, title]);
});

it("ends a doubt that a person confirmed", () => {
  expect(settle({ 0: "right" })).toEqual({ ...content, unsure: [title] });
});

it("writes another reading that was chosen", () => {
  expect(settle({ 0: "1", 1: "0" })).toEqual({
    ...content,
    title: "Bums",
    ingredients: ["1 c. milk", "8 c. flour"],
    unsure: [],
  });
});

it("stays with a line that moves, and ends when its words change", () => {
  const moved = settle({}, { ingredients: ["3 c. flour", "1 c. milk"] });
  expect(moved.unsure).toEqual([flour, title]);
  const changed = settle({}, { ingredients: ["4 c. flour"], title: "Rolls" });
  expect(changed.unsure).toEqual([]);
});

it("shows the full width of a doubt that was stored without its sides (IMP-6)", () => {
  const stored = {
    field: "title",
    text: "Buns",
    otherReadings: [],
    place: { scanId: "a-scan", top: 10, bottom: 20 },
  };
  expect(doubtSchema.parse(stored).place).toMatchObject({
    left: 0,
    right: 100,
  });
});
