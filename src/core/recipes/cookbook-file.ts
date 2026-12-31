import { z } from "zod";
import { cleanText } from "../clean-text";
import { AppError } from "../errors";
import { doubtFields, settleDoubts } from "./doubt";
import type { Recipe, RecipeContent } from "./recipe";
import { MAX_ROWS, recipeFormSchema, toRecipeForm } from "./recipe-form";
import { groupRows } from "./rows";

/**
 * The file a cookbook is downloaded as: a web page that any browser can show,
 * with the same recipes inside in the schema.org format, for this app and
 * others to read. Scans are files beside it, which it names. See decisions 3
 * and 7 in `docs/decisions`.
 */

/**
 * The largest file that can be restored, in bytes. It holds well over a
 * thousand ordinary recipes, and Vercel accepts little more than this.
 */
export const MAX_FILE_BYTES = 4_000_000;

/** The most recipes in one cookbook (BOOK-16), and so in one file. */
export const MAX_RECIPES = 5_000;

// A file from a newer format than this is refused. New fields that older
// versions may ignore do not need a new number.
const FORMAT = 1;

const text = z.string().default("");
const uncheckedText = z
  .string()
  .transform(cleanText)
  .pipe(z.string().max(20_000));

const recipeInFileSchema = z.object({
  name: z.string(),
  author: z.object({ name: z.string() }).optional(),
  description: text,
  recipeYield: text,
  prepTime: text,
  cookTime: text,
  recipeIngredient: z.array(z.string()).default([]),
  recipeInstructions: z.array(z.object({ text: z.string() })).default([]),
  comment: z.object({ text: z.string() }).optional(),
  keywords: z
    .array(z.string().transform(cleanText).pipe(z.string().max(100)))
    .max(100)
    .default([]),
  inLanguage: text,
  image: text,
  associatedMedia: z.array(z.object({ contentUrl: z.string() })).default([]),
  /** Not in schema.org: what nobody has checked against the original yet. */
  unsure: z
    .array(
      z.object({
        field: z.enum(doubtFields),
        text: uncheckedText,
        otherReadings: z.array(uncheckedText).max(20),
      }),
    )
    .max(2 * MAX_ROWS)
    .default([]),
});

const fileSchema = z.object({
  "@graph": z.array(recipeInFileSchema),
});

/** A scan or photo that belongs beside the file. */
export interface ScanFile {
  /** Where it goes, seen from the file. */
  path: string;
  recipeId: string;
  scanId: string;
}

type Paths = Pick<RecipeInFile, "photo" | "scans">;

/** A recipe from a file, and where its files are, seen from the file. */
export interface RecipeInFile {
  content: RecipeContent;
  scans: string[];
  /** Of the dish, or `null`. */
  photo: string | null;
}

/** Says where the scans and photos go that belong beside a cookbook's file. */
export function listScanFiles(recipes: Recipe[]): ScanFile[] {
  return recipes.flatMap((recipe, i) => {
    const { id: recipeId, scans, photo } = recipe;
    const paths = findPaths(recipe, i);
    const files = scans.map(({ id }, k) => ({
      path: paths.scans[k]!,
      recipeId,
      scanId: id,
    }));
    if (!photo || !paths.photo) return files;
    return [{ path: paths.photo, recipeId, scanId: photo.id }, ...files];
  });
}

/** Names the files of the recipe at this place in the cookbook. */
function findPaths({ scans, photo }: Recipe, index: number): Paths {
  const name = `recipe-${index + 1}`;
  return {
    photo: photo && `photos/${name}.jpg`,
    scans: scans.map(
      ({ type }, k) =>
        `scans/${name}-${k + 1}.${type === "image/jpeg" ? "jpg" : "pdf"}`,
    ),
  };
}

/** Writes a cookbook as a file (BOOK-8). */
export function writeCookbookFile(name: string, recipes: Recipe[]): string {
  const paths = recipes.map(findPaths);
  const data = {
    "@context": "https://schema.org",
    "@graph": recipes.map((recipe, i) => ({
      ...describeRecipe(recipe.content),
      // Where it is on a scan is left out, as scans get new ids elsewhere.
      unsure: recipe.content.unsure.map(({ field, text, otherReadings }) => ({
        field,
        text,
        otherReadings,
      })),
      image: paths[i]!.photo ?? undefined,
      associatedMedia: paths[i]!.scans.map((contentUrl) => ({
        "@type": "MediaObject",
        contentUrl,
      })),
      dateCreated: recipe.addedAt.toISOString(),
      dateModified: recipe.changedAt.toISOString(),
    })),
  };
  // Without "<", nothing in a recipe can end the script early.
  const json = JSON.stringify(data).replaceAll("<", "\\u003c");
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src 'self' file:">
<meta name="viewport" content="width=device-width">
<title>${escape(name)}</title>
<script type="application/ld+json" id="smorgasbook-${FORMAT}">${json}</script>
<style>
:root { color-scheme: light dark }
body { max-width: 34rem; margin: 0 auto; padding: 1rem; font: 1.125rem/1.6 Georgia, serif; overflow-wrap: anywhere }
article { margin-top: 3rem; border-top: 1px solid; break-before: page }
.written { white-space: pre-line }
img { display: block; max-width: 100%; margin: 1rem 0 }
</style>
</head>
<body>
<h1>${escape(name)}</h1>
<ol>
${recipes.map(({ content }, i) => `<li><a href="#recipe-${i + 1}">${escape(content.title)}</a></li>`).join("\n")}
</ol>
${recipes.map((recipe, i) => showRecipe(recipe.content, `recipe-${i + 1}`, paths[i]!)).join("\n")}
</body>
</html>
`;
}

/**
 * Reads the recipes from a downloaded file (BOOK-9). They keep to the same
 * limits as recipes that are typed in, because anyone can edit a file.
 *
 * @throws AppError of the kind `invalid-input`
 */
export function readCookbookFile(file: string): RecipeInFile[] {
  // What every zip file begins with. The page takes it apart, if it can.
  if (file.startsWith("PK\x03\x04")) {
    throw new AppError(
      "invalid-input",
      "This is a zip file. Unpack it, and choose the web page that was in it.",
    );
  }
  const start =
    /<script type="application\/ld\+json" id="smorgasbook-(\d{1,4})">/.exec(
      file,
    );
  if (!start) throw notACookbook();
  if (Number(start[1]) > FORMAT) {
    throw new AppError(
      "invalid-input",
      "This file comes from a newer version of Smorgasbook. Ask your host to update this site first.",
    );
  }
  const from = start.index + start[0].length;
  const to = file.indexOf("</script>", from);
  const found = fileSchema.safeParse(parseJson(file.slice(from, to)));
  if (to === -1 || !found.success) throw notACookbook();
  const recipes = found.data["@graph"];
  if (recipes.length > MAX_RECIPES) {
    throw new AppError(
      "invalid-input",
      `This file has more than ${MAX_RECIPES.toLocaleString("en")} recipes, the most a cookbook can hold. Nothing was restored.`,
    );
  }
  return recipes.map((recipe) => ({
    content: readRecipe(recipe),
    scans: recipe.associatedMedia.map(({ contentUrl }) => contentUrl),
    photo: recipe.image || null,
  }));
}

/** Tells whether two recipes say the same. */
export function fingerprint(content: RecipeContent): string {
  return JSON.stringify(describeRecipe(content));
}

/** Leaves out what was not written down. */
function describeRecipe(content: RecipeContent) {
  const { fromPerson, ingredients, steps, notes, tags } = content;
  return {
    "@type": "Recipe",
    name: content.title,
    author: fromPerson ? { "@type": "Person", name: fromPerson } : undefined,
    description: content.description || undefined,
    recipeYield: content.servings || undefined,
    // As written. The format prefers "PT1H", but "until golden" has no such form.
    prepTime: content.prepTime || undefined,
    cookTime: content.cookTime || undefined,
    recipeIngredient: ingredients.length > 0 ? ingredients : undefined,
    recipeInstructions:
      steps.length > 0
        ? steps.map((step) => ({ "@type": "HowToStep", text: step }))
        : undefined,
    comment: notes ? { "@type": "Comment", text: notes } : undefined,
    keywords: tags.length > 0 ? tags : undefined,
    inLanguage: content.language || undefined,
  };
}

function readRecipe(recipe: z.infer<typeof recipeInFileSchema>): RecipeContent {
  const tags = recipe.keywords;
  const form = toRecipeForm({
    title: recipe.name,
    fromPerson: recipe.author?.name ?? "",
    description: recipe.description,
    servings: recipe.recipeYield,
    prepTime: recipe.prepTime,
    cookTime: recipe.cookTime,
    ingredients: recipe.recipeIngredient,
    steps: recipe.recipeInstructions.map((step) => step.text),
    notes: recipe.comment?.text ?? "",
    tags,
    language: recipe.inLanguage,
    unsure: [],
  });
  const checked = recipeFormSchema.safeParse(form);
  if (checked.success) {
    const doubts = recipe.unsure.map((doubt) => ({ ...doubt, place: null }));
    return settleDoubts({ ...checked.data, tags, unsure: [] }, doubts, {});
  }
  const title = recipe.name.trim().slice(0, 50) || "without a title";
  throw new AppError(
    "invalid-input",
    `Nothing was restored, because of the recipe “${title}”: ${checked.error.issues[0]!.message}`,
  );
}

function showRecipe(
  content: RecipeContent,
  id: string,
  { photo, scans }: Paths,
): string {
  const lang = content.language ? ` lang="${escape(content.language)}"` : "";
  const show = (before: string, value: string, after: string) =>
    value && before + escape(value) + after;
  const list = (title: string, tag: "ul" | "ol", rows: string[]) =>
    rows.length === 0
      ? ""
      : [
          `<h3>${title}</h3>`,
          ...groupRows(rows).flatMap(({ heading, lines, start }) => [
            show(`<h4${lang}>`, heading, "</h4>"),
            `<${tag}${lang}${tag === "ol" ? ` start="${start}"` : ""}>`,
            ...lines.map((line) => `<li>${escape(line)}</li>`),
            `</${tag}>`,
          ]),
        ].join("\n");
  return [
    `<article id="${id}">`,
    `<h2${lang}>${escape(content.title)}</h2>`,
    show("<p>From ", content.fromPerson, "</p>"),
    photo && `<img src="${photo}" alt="The dish" loading="lazy">`,
    show(`<p class="written"${lang}>`, content.description, "</p>"),
    show(`<p>Servings: <span${lang}>`, content.servings, "</span></p>"),
    show(`<p>Preparation: <span${lang}>`, content.prepTime, "</span></p>"),
    show(`<p>Cooking: <span${lang}>`, content.cookTime, "</span></p>"),
    list("Ingredients", "ul", content.ingredients),
    list("Steps", "ol", content.steps),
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
    "</article>",
  ]
    .filter(Boolean)
    .join("\n");
}

function escape(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function parseJson(json: string): unknown {
  try {
    return JSON.parse(json);
  } catch {
    // The caller refuses anything that is not a cookbook.
    return null;
  }
}

function notACookbook(): AppError {
  return new AppError(
    "invalid-input",
    "This is not a cookbook from Smorgasbook, so nothing was restored. Choose a file you downloaded here before. Its name ends in .html.",
  );
}
