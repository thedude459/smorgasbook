import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  listScanFiles,
  readCookbookFile,
  writeCookbookFile as write,
} from "./cookbook-file";
import type { Recipe, RecipeContent } from "./recipe";

const now = new Date("2026-03-01T12:00:00.000Z");

const full: RecipeContent = {
  title: "Test köttbullar & <b>more</b>",
  fromPerson: 'Grandma "Test"',
  description: "Every winter.\n\n</script><script>alert(1)</script>",
  servings: "4 to 6",
  prepTime: "about an hour",
  cookTime: "until brown",
  ingredients: ["butter the size of an egg", "½ onion <!-- small -->"],
  steps: ["Mix.", "Fry at 200° & wait.", "Add <b>1</b> egg."],
  notes: "Good with lingonberries\nand potatoes 👩‍🍳",
  tags: ["winter", "Sweden"],
  language: "sv",
  unsure: [
    {
      field: "steps",
      text: "Add <b>1</b> egg.",
      otherReadings: ["Add </script> eggs."],
      place: null,
    },
  ],
};

const bare: RecipeContent = {
  title: "Test tea",
  fromPerson: "",
  description: "",
  servings: "",
  prepTime: "",
  cookTime: "",
  ingredients: [],
  steps: [],
  notes: "",
  tags: [],
  language: "",
  unsure: [],
};

const look = {
  style: "h1 { color: red }",
  stylePlate: (name: string) => ({ letter: name.slice(0, 1), colour: 3 }),
};
const writeCookbookFile = (name: string, recipes: Recipe[]) =>
  write(name, recipes, look);

function recipe(content: RecipeContent): Recipe {
  return {
    id: "id",
    cookbookId: "book",
    content,
    addedBy: "secret-person-id",
    addedAt: now,
    changedBy: "secret-person-id",
    changedAt: now,
    version: 1,
    deletedAt: null,
    copiedFrom: null,
    scans: [],
    photo: null,
  };
}

function fileWith(json: string, format = "1") {
  return `<script type="application/ld+json" id="smorgasbook-${format}">${json}</script>`;
}

const contentsOf = (file: string) =>
  readCookbookFile(file).map(({ content }) => content);

const refusal = (message: RegExp) =>
  expect.objectContaining({
    kind: "invalid-input",
    message: expect.stringMatching(message),
  });

describe("a cookbook file (BOOK-8, BOOK-9)", () => {
  it("gives back every word", () => {
    const file = writeCookbookFile("Test", [recipe(full), recipe(bare)]);
    expect(contentsOf(file)).toEqual([full, bare]);
  });

  it("gives back an empty cookbook", () => {
    expect(readCookbookFile(writeCookbookFile("Test", []))).toEqual([]);
  });

  it("holds schema.org recipes for other apps", () => {
    const file = writeCookbookFile("Test", [recipe(full)]);
    const json = /ld\+json" id="[^"]+">(.*?)<\/script>/s.exec(file)![1]!;
    expect(JSON.parse(json)).toMatchObject({
      "@context": "https://schema.org",
      "@graph": [
        {
          "@type": "Recipe",
          name: full.title,
          author: { "@type": "Person", name: full.fromPerson },
          recipeIngredient: full.ingredients,
          recipeInstructions: [
            { "@type": "HowToStep", text: "Mix." },
            { "@type": "HowToStep", text: full.steps[1] },
            { "@type": "HowToStep", text: full.steps[2] },
          ],
        },
      ],
    });
  });

  it("cannot be made to run what is written in a recipe or name", () => {
    const evil = { ...full, language: '"><script>', tags: ["<script>"] };
    const file = writeCookbookFile("<script>Test", [recipe(evil)]);
    expect(file.match(/<script/g)).toHaveLength(1);
    expect(file.match(/<\/script/g)).toHaveLength(1);
    expect(file).not.toContain("<b>");
    expect(file).not.toContain("<!--");
    expect(file).toContain("default-src 'none'");
  });

  it("shows headings, and goes on counting the steps (BOOK-12)", () => {
    const steps = ["Mix.", "# The <sauce>", "Stir."];
    const file = writeCookbookFile("Test", [recipe({ ...full, steps })]);
    expect(file).toContain(
      '<li>Mix.</li>\n</ol>\n<h4 lang="sv">The &lt;sauce&gt;</h4>\n<ol lang="sv" start="2">\n<li>Stir.</li>',
    );
    expect(contentsOf(file)[0]!.steps).toEqual(steps);
  });

  it("has the look it was given, with a plate for each person", () => {
    const evil = { ...bare, fromPerson: "<b>Test" };
    const file = writeCookbookFile("Test", [recipe(evil), recipe(bare)]);
    expect(file).toContain("<style>\nh1 { color: red }\n</style>");
    const plate = '<span class="plate plate-3" aria-hidden="true">&lt;</span>';
    expect(file).toContain(`<p class="from">${plate}<span>From &lt;b&gt;Test`);
    expect(file).toContain('<span class="plate" aria-hidden="true"></span>');
    expect(file).toContain("<p>2 recipes</p>");
  });

  it("does not give away the ids of people", () => {
    const file = writeCookbookFile("Test", [recipe(full)]);
    expect(file).not.toContain("secret-person-id");
  });

  it("reads a file that lacks what is not written down", () => {
    const file = fileWith('{"@graph":[{"name":" Test tea ","future":1}]}');
    expect(contentsOf(file)).toEqual([bare]);
  });

  it.each([
    ["an empty file", ""],
    ["another page", "<html><script>1</script></html>"],
    ["a file that was cut off", fileWith("{").replace("</script>", "")],
    ["broken contents", fileWith("{")],
    ["other contents", fileWith("[1]")],
    ["a wrong kind of value", fileWith('{"@graph":[{"name":5}]}')],
  ])("refuses %s", (_, file) => {
    expect(() => readCookbookFile(file)).toThrow(refusal(/not a cookbook/));
  });

  it("refuses more recipes than a cookbook can hold (BOOK-16)", () => {
    const many = { "@graph": Array(5001).fill({ name: "Test tea" }) };
    expect(() => readCookbookFile(fileWith(JSON.stringify(many)))).toThrow(
      refusal(/more than 5,000 recipes/),
    );
  });

  it("removes invisible characters that someone put in a file (BOOK-15)", () => {
    const entry = {
      name: "Test\u202e tea",
      keywords: ["win\u200bter"],
      recipeIngredient: ["te\u0000a"],
    };
    const file = fileWith(JSON.stringify({ "@graph": [entry] }));
    expect(contentsOf(file)).toEqual([
      { ...bare, title: "Test tea", tags: ["winter"], ingredients: ["tea"] },
    ]);
  });

  it("refuses a file from a newer format", () => {
    const file = fileWith('{"@graph":[]}', "2");
    expect(() => readCookbookFile(file)).toThrow(refusal(/newer version/));
  });

  it.each([
    [{ name: "Test pie", recipeYield: "x".repeat(201) }, /“Test pie”.*serving/],
    [{ name: " " }, /“without a title”.*title/],
    [{ name: "Test pie", inLanguage: "<script>" }, /“Test pie”.*language/],
  ])("keeps to the limits of the form, naming the recipe", (entry, message) => {
    const file = fileWith(JSON.stringify({ "@graph": [entry] }));
    expect(() => readCookbookFile(file)).toThrow(refusal(message));
  });

  it("can still be read, as the sample on the website is", () => {
    const file = readFileSync("website/public/sample-cookbook.html", "utf8");
    expect(readCookbookFile(file)).toHaveLength(6);
  });
});

describe("scans beside a cookbook file (BOOK-8, BOOK-9)", () => {
  const scan = (id: string, type: "image/jpeg" | "application/pdf") => ({
    id,
    type,
    addedAt: now,
    hash: "",
  });
  const recipes = [
    { ...recipe(bare), id: "tea" },
    {
      ...recipe(full),
      id: "soup",
      scans: [scan("a", "image/jpeg"), scan("b", "application/pdf")],
    },
  ];

  it("names each one, in the data and on the page", () => {
    const paths = ["scans/recipe-2-1.jpg", "scans/recipe-2-2.pdf"];
    expect(listScanFiles(recipes)).toEqual([
      { path: paths[0], recipeId: "soup", scanId: "a" },
      { path: paths[1], recipeId: "soup", scanId: "b" },
    ]);
    const file = writeCookbookFile("Test", recipes);
    expect(readCookbookFile(file).map(({ scans }) => scans)).toEqual([
      [],
      paths,
    ]);
    expect(file).toContain(`<img src="${paths[0]}" alt="Original, 1 of 2"`);
    expect(file).toContain(`<a href="${paths[1]}">Open the PDF`);
  });

  it("names the photo of the dish apart from them (BOOK-11)", () => {
    const photo = { id: "photo", smallId: "small" };
    const file = [recipes[0]!, { ...recipes[1]!, photo }];
    const path = "photos/recipe-2.jpg";
    expect(listScanFiles(file)).toHaveLength(3);
    expect(listScanFiles(file)[0]).toEqual({
      path,
      recipeId: "soup",
      scanId: "photo",
    });
    const written = writeCookbookFile("Test", file);
    expect(readCookbookFile(written).map((found) => found.photo)).toEqual([
      null,
      path,
    ]);
    expect(written).toContain(`<img src="${path}" alt="The dish"`);
  });

  it("says what to do with a zip file that nothing took apart", () => {
    expect(() => readCookbookFile("PK\x03\x04 something")).toThrow(
      refusal(/Unpack it/),
    );
  });
});
