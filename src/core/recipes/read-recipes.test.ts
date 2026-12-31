import { describe, expect, it, vi } from "vitest";
import type { RecipeReader } from "../ports/recipe-reader";
import { readRecipes } from "./read-recipes";

const page = new Uint8Array([1]);
const soon = AbortSignal.timeout(60_000);

const buns = {
  title: "Cardamom buns",
  fromPerson: "Rose",
  description: "",
  servings: "",
  prepTime: "",
  cookTime: "",
  ingredients: ["1 c. warm milk", "3 1/2 c. flour", "# Filling", "1 T. sugar"],
  steps: ["Foam the yeast.", "Bake till golden."],
  notes: "",
  language: "en",
  pages: [1, 2],
  doubts: [] as object[],
};
const doubt = {
  field: "ingredients",
  row: 2,
  otherReadings: ["2 1/2 c. flour"],
  page: 1,
  top: 40,
  bottom: 48,
  left: 5,
  right: 30,
};

/** A model that gives these answers, one after the other. */
function answering(...answers: unknown[]) {
  const read = vi.fn<RecipeReader["read"]>();
  for (const answer of answers) {
    read.mockResolvedValueOnce(
      typeof answer === "string" ? answer : JSON.stringify(answer),
    );
  }
  return { read };
}

const answerWith = (...recipes: object[]) => ({ recipes, unreadable: [] });

async function readOne(recipe: object, pages = [page, page]) {
  const reader = answering(answerWith(recipe));
  const { recipes } = await readRecipes(reader, pages, soon);
  return recipes[0]!;
}

describe("reading recipes", () => {
  it("makes one recipe of the front and back of a card (IMP-3)", async () => {
    const recipe = await readOne(buns);
    expect(recipe.pages).toEqual([0, 1]);
    expect(recipe.content).toMatchObject({
      title: "Cardamom buns",
      ingredients: buns.ingredients,
      steps: buns.steps,
      tags: [],
      language: "en",
    });
  });

  it("finds several recipes in one upload (IMP-4)", async () => {
    const soup = { ...buns, title: "Pea soup", pages: [2] };
    const reader = answering(answerWith(buns, soup));
    const { recipes } = await readRecipes(reader, [page, page], soon);
    expect(recipes.map(({ content }) => content.title)).toEqual([
      "Cardamom buns",
      "Pea soup",
    ]);
    expect(recipes[1]!.pages).toEqual([1]);
  });

  it("leaves what is missing empty, even the title (IMP-5)", async () => {
    const { content } = await readOne({ ...buns, title: "" });
    expect(content).toMatchObject({ title: "", cookTime: "", servings: "" });
  });

  it("lists doubtful readings with their place (IMP-6)", async () => {
    const { doubts } = await readOne({ ...buns, doubts: [doubt] });
    expect(doubts).toEqual([
      {
        field: "ingredients",
        text: "3 1/2 c. flour",
        otherReadings: ["2 1/2 c. flour"],
        place: { page: 0, top: 40, bottom: 48, left: 5, right: 30 },
      },
    ]);
  });

  it("keeps a doubt with its own row when empty rows are left out", async () => {
    const ingredients = ["1 c. warm milk", " ", "3 1/2 c. flour"];
    const recipe = await readOne({
      ...buns,
      ingredients,
      doubts: [{ ...doubt, row: 3 }],
    });
    expect(recipe.content.ingredients).toEqual([
      "1 c. warm milk",
      "3 1/2 c. flour",
    ]);
    expect(recipe.doubts[0]!.text).toBe("3 1/2 c. flour");
  });

  it.each([
    ["an end before its start", { left: 60, right: 40 }],
    ["pixels instead of percent", { left: 200, right: 900 }],
  ])("shows the full width with %s", async (_, wrong) => {
    const { doubts } = await readOne({
      ...buns,
      doubts: [{ ...doubt, ...wrong }],
    });
    const place = { page: 0, top: 40, bottom: 48, left: 0, right: 100 };
    expect(doubts[0]!.place).toEqual(place);
  });

  it.each([
    ["a page that is not there", { page: 7 }],
    ["an end above its start", { top: 60, bottom: 40 }],
    ["pixels instead of percent", { top: 800, bottom: 900 }],
  ])("keeps a doubt but not its place with %s", async (_, wrong) => {
    const { doubts } = await readOne({
      ...buns,
      doubts: [{ ...doubt, ...wrong }],
    });
    expect(doubts).toMatchObject([{ text: "3 1/2 c. flour", place: null }]);
  });

  it("keeps the whole text for a doubt about another field", async () => {
    const { doubts } = await readOne({
      ...buns,
      doubts: [{ ...doubt, field: "title", row: 0 }],
    });
    expect(doubts).toMatchObject([{ field: "title", text: "Cardamom buns" }]);
  });

  it("takes all pages if the model names none that exist", async () => {
    expect((await readOne({ ...buns, pages: [0, 9] })).pages).toEqual([0, 1]);
  });

  it("knows the language of a region, and says nothing of others", async () => {
    const french = await readOne({ ...buns, language: "fr-CA" });
    expect(french.content.language).toBe("fr");
    const other = await readOne({ ...buns, language: "tlh" });
    expect(other.content.language).toBe("");
  });

  it("removes invisible characters (BOOK-15)", async () => {
    const { content } = await readOne({ ...buns, title: "Bu\u202Ens\u200B" });
    expect(content.title).toBe("Buns");
  });

  it("says which pages could not be read, and why (IMP-8)", async () => {
    const reader = answering({
      recipes: [],
      unreadable: [
        { page: 2, problem: "too-dark" },
        { page: 5, problem: "blurry" },
      ],
    });
    expect(await readRecipes(reader, [page, page], soon)).toEqual({
      recipes: [],
      unreadable: [{ page: 1, problem: "too-dark" }],
    });
  });

  it("finds the answer in a code block", async () => {
    const reply = `Here it is:\n\`\`\`json\n${JSON.stringify(answerWith(buns))}\n\`\`\``;
    const { recipes } = await readRecipes(answering(reply), [page], soon);
    expect(recipes).toHaveLength(1);
  });

  it("asks for a form that says every field, and no others", async () => {
    const reader = answering(answerWith());
    await readRecipes(reader, [page], soon);
    const { schema, correction } = reader.read.mock.calls[0]![0];
    expect(correction).toBeNull();
    expect(schema).toMatchObject({
      additionalProperties: false,
      required: ["recipes", "unreadable"],
      properties: {
        recipes: { items: { additionalProperties: false } },
      },
    });
  });

  it.each([0, 11])("refuses %i pages without asking (QUA-4)", async (count) => {
    const reader = answering();
    const pages = Array.from({ length: count }, () => page);
    await expect(readRecipes(reader, pages, soon)).rejects.toMatchObject({
      kind: "invalid-input",
    });
    expect(reader.read).not.toHaveBeenCalled();
  });
});

describe("an answer that does not fit", () => {
  it.each([
    ["no JSON", "I see a card.", /not JSON/],
    ["nothing", "", /not JSON/],
    ["a missing field", { recipes: [{}], unreadable: [] }, /recipes\.0\.title/],
    [
      "a doubt about no row",
      answerWith({ ...buns, doubts: [{ ...doubt, row: 9 }] }),
      /no row 9 in ingredients/,
    ],
    [
      "far too many rows",
      answerWith({ ...buns, steps: Array(301).fill("Stir.") }),
      /too many/,
    ],
    [
      "a title as long as a book",
      answerWith({ ...buns, title: "x".repeat(201) }),
      /at most 200/,
    ],
  ])("may be corrected once: %s", async (_, wrong, problem) => {
    const reader = answering(wrong, answerWith(buns));
    const { recipes } = await readRecipes(reader, [page], soon);
    expect(recipes).toHaveLength(1);
    const { correction } = reader.read.mock.calls[1]![0];
    expect(correction!.reply).not.toBe("");
    expect(correction!.problem).toMatch(problem);
  });

  it("ends in a clear message the second time (IMP-8)", async () => {
    const reader = answering("no", "no", answerWith(buns));
    await expect(readRecipes(reader, [page], soon)).rejects.toMatchObject({
      kind: "service-unavailable",
      message: expect.stringMatching(/write the recipe yourself/) as string,
    });
    expect(reader.read).toHaveBeenCalledTimes(2);
  });

  it("does not ask again when the service itself fails", async () => {
    const read = vi.fn().mockRejectedValue(new Error("down"));
    await expect(readRecipes({ read }, [page], soon)).rejects.toThrow("down");
    expect(read).toHaveBeenCalledTimes(1);
  });
});
