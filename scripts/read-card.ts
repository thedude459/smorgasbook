/**
 * Reads photos with the AI model of a site and prints what it found, to try
 * how well a model does with real cards before choosing it (HOST-4). See
 * website/src/content/docs/host/reader.md.
 *
 * Node.js runs this file as it is, like copy-scans.ts.
 */
import { readFile } from "node:fs/promises";
import { openReader } from "../src/config/open-reader.ts";
import { readReaderSettings, SettingsError } from "../src/config/settings.ts";
import { readRecipes, type Reading } from "../src/core/recipes/read-recipes.ts";
import { readScan } from "../src/core/recipes/scan.ts";

const USAGE = `Reads photos of a recipe with an AI model, and prints it.

  npm run read-card -- front.jpg back.jpg

The photos are sent to the AI service. Nothing is saved. Put the settings for
the model, such as READER, in a file named .env.reader.`;

/** A model at home can need many minutes. */
const TIME_LIMIT = 30 * 60_000;

async function readPage(path: string): Promise<Uint8Array> {
  const { type, file } = readScan(await readFile(path));
  if (type === "image/jpeg") return file;
  throw new Error(`${path} is a PDF. This command reads only JPEG photos.`);
}

function print({ recipes, unreadable }: Reading): void {
  for (const { page, problem } of unreadable) {
    console.log(`\nPhoto ${page + 1} could not be read: ${problem}`);
  }
  if (recipes.length === 0) console.log("\nNo recipe was found.");
  for (const { content, doubts, pages } of recipes) {
    console.log(`\n=== ${content.title || "(no title)"}`);
    console.log(`photos: ${pages.map((page) => page + 1).join(", ")}`);
    for (const [name, value] of Object.entries(content)) {
      if (name === "title" || value.length === 0) continue;
      const lines = Array.isArray(value)
        ? value.map((row, index) => `\n  ${index + 1}. ${row}`)
        : [` ${value}`];
      console.log(`${name}:${lines.join("")}`);
    }
    console.log(`\nTo check: ${doubts.length || "nothing"}`);
    for (const { field, row, otherReadings } of doubts) {
      const where = row === null ? field : `${field} ${row + 1}`;
      const others = otherReadings.map((other) => `"${other}"`).join(" or ");
      console.log(`  ${where}${others && `: or ${others}`}`);
    }
  }
}

async function run(paths: string[]): Promise<void> {
  if (paths.length === 0) throw new Error(USAGE);
  const settings = readReaderSettings(process.env);
  if (!settings) {
    throw new SettingsError(
      "READER",
      "is missing. Put the settings for the model in a file named .env.reader",
    );
  }
  const pages = await Promise.all(paths.map(readPage));
  const reader = await openReader(settings);
  console.log(`Asking ${settings.model}`);
  const start = Date.now();
  print(await readRecipes(reader, pages, AbortSignal.timeout(TIME_LIMIT)));
  console.log(`\nTook ${Math.round((Date.now() - start) / 1000)} seconds.`);
}

try {
  await run(process.argv.slice(2));
} catch (error) {
  const { message, cause } = error as Error;
  console.error(cause instanceof Error ? `${message}\n${cause}` : message);
  process.exitCode = 1;
}
