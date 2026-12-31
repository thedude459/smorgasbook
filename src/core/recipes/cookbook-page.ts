import type { RecipeContent } from "./recipe";
import { groupRows } from "./rows";
import { splitStory } from "./story";

/** How the page looks, which is not a matter for the rules in `core/`. */
export interface PageLook {
  /** CSS. It can load nothing but fonts that are written into it. */
  style: string;
  /** Picks the plate of the person a recipe comes from. */
  stylePlate: (name: string) => { letter: string; colour: number };
}

/** Where a recipe's files are, seen from the page. */
export interface Paths {
  scans: string[];
  /** Of the dish, or `null`. */
  photo: string | null;
}

/**
 * Writes the page that people see when they open a downloaded cookbook. It
 * needs nothing but the scans beside it, and no script may run in it.
 *
 * @param data - goes into the page's head as it is, so it must be safe HTML
 */
export function writeCookbookPage(
  name: string,
  recipes: { content: RecipeContent; paths: Paths }[],
  look: PageLook,
  data: string,
): string {
  const count = recipes.length === 1 ? "1 recipe" : `${recipes.length} recipes`;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; font-src data:; img-src 'self' file:">
<meta name="viewport" content="width=device-width">
<title>${escape(name)}</title>
${data}
<style>
${look.style}
</style>
</head>
<body>
<header>
<div class="label">
<h1>${escape(name)}</h1>
<p>${count}</p>
</div>
</header>
<main>
<ol class="contents">
${recipes.map(({ content }, i) => showEntry(content, i, look)).join("\n")}
</ol>
${recipes.map((recipe, i) => showRecipe(recipe.content, i, recipe.paths, look)).join("\n")}
</main>
</body>
</html>
`;
}

/** A line in the list at the top. */
function showEntry(
  { title, fromPerson }: RecipeContent,
  index: number,
  look: PageLook,
): string {
  const from = show("<small>From ", fromPerson, "</small>");
  return `<li>${showPlate(fromPerson, look)}<span><a href="#recipe-${index + 1}">${escape(title)}</a>${from}</span></li>`;
}

function showRecipe(
  content: RecipeContent,
  index: number,
  { photo, scans }: Paths,
  look: PageLook,
): string {
  const lang = content.language ? ` lang="${escape(content.language)}"` : "";
  const { opening, rest } = splitStory(content.description);
  const facts = [
    ["Servings", content.servings],
    ["Preparation", content.prepTime],
    ["Cooking", content.cookTime],
  ].map(([label, value]) =>
    show(`<div><dt>${label}</dt><dd${lang}>`, value!, "</dd></div>"),
  );
  return [
    `<article id="recipe-${index + 1}">`,
    `<h2${lang}>${escape(content.title)}</h2>`,
    content.fromPerson &&
      `<p class="from">${showPlate(content.fromPerson, look)}<span>From ${escape(content.fromPerson)}</span></p>`,
    show(`<p class="opening"${lang}>`, opening, "</p>"),
    photo && `<img src="${photo}" alt="The dish" loading="lazy">`,
    show(`<p class="written"${lang}>`, rest, "</p>"),
    facts.some(Boolean) && `<dl>${facts.join("")}</dl>`,
    '<div class="cooking">',
    showList("Ingredients", "ul", content.ingredients, lang),
    showList("Steps", "ol", content.steps, lang),
    "</div>",
    show(`<h3>Notes</h3>\n<p class="written"${lang}>`, content.notes, "</p>"),
    content.unsure.length > 0 &&
      `<p>Hard to read on the original, and not checked yet: ${content.unsure.map((doubt) => `“${escape(doubt.text)}”`).join(", ")}</p>`,
    show("<p>Tags: ", content.tags.join(", "), "</p>"),
    scans.length > 0 && "<h3>The original</h3>",
    ...scans.map((path, i) =>
      path.endsWith(".jpg")
        ? `<img src="${path}" alt="Original, ${i + 1} of ${scans.length}" loading="lazy">`
        : `<p><a href="${path}">Open the PDF (original, ${i + 1} of ${scans.length})</a></p>`,
    ),
    '<p class="back"><a href="#top">Back to the top</a></p>',
    "</article>",
  ]
    .filter(Boolean)
    .join("\n");
}

function showList(
  title: string,
  tag: "ul" | "ol",
  rows: string[],
  lang: string,
): string {
  if (rows.length === 0) return "";
  return [
    `<section>\n<h3>${title}</h3>`,
    ...groupRows(rows).flatMap(({ heading, lines, start }) => [
      show(`<h4${lang}>`, heading, "</h4>"),
      `<${tag}${lang}${tag === "ol" ? ` start="${start}"` : ""}>`,
      ...lines.map((line) => `<li>${escape(line)}</li>`),
      `</${tag}>`,
    ]),
    "</section>",
  ].join("\n");
}

/** A recipe without a name gets an empty one. */
function showPlate(name: string, look: PageLook): string {
  const { letter, colour } = look.stylePlate(name);
  const kind = name ? `plate plate-${colour}` : "plate";
  return `<span class="${kind}" aria-hidden="true">${escape(letter)}</span>`;
}

function show(before: string, value: string, after: string): string {
  return value && before + escape(value) + after;
}

function escape(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}
