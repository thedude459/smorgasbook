import { z } from "zod";
import {
  MAX_FILE_BYTES,
  MAX_RECIPES,
  writeCookbookFile,
} from "./cookbook-file";
import type { Recipe } from "./recipe";

/**
 * The most scans and photos in one download. Vercel stops sending after 300
 * seconds. Most take about 1 MB, so this leaves time for a slow connection.
 */
const MAX_FILES = 200;

/** Leaves room for the look of the page, mostly its font. */
const MAX_BYTES = MAX_FILE_BYTES - 100_000;

/**
 * A part of a cookbook that is too large for one download. It holds the
 * recipes whose ids are in a range, which stays the same when recipes are
 * added, edited or deleted between two parts. So none can be missed.
 */
export const downloadPartSchema = z.object({
  number: z.coerce.number().int().min(1).max(MAX_RECIPES),
  count: z.coerce.number().int().min(1).max(MAX_RECIPES),
  /** The first id in it. Empty for the first part. */
  from: z.string().max(100).default(""),
  /** The first id after it, or `null` for the last part. */
  to: z.string().max(100).nullable().default(null),
});

/** A part of a cookbook, from `splitForDownload`. */
export type DownloadPart = z.infer<typeof downloadPartSchema>;

/** Splits a cookbook so that each part can be sent and restored (BOOK-8). */
export function splitForDownload(recipes: readonly Recipe[]): DownloadPart[] {
  const starts = [""];
  let files = 0;
  let bytes = 0;
  for (const recipe of recipes.toSorted(byId)) {
    const ownFiles = recipe.scans.length + (recipe.photo ? 1 : 0);
    const ownBytes = measure(recipe);
    const isFull = files + ownFiles > MAX_FILES || bytes + ownBytes > MAX_BYTES;
    if (isFull && bytes > 0) {
      starts.push(recipe.id);
      files = 0;
      bytes = 0;
    }
    files += ownFiles;
    bytes += ownBytes;
  }
  return starts.map((from, i) => ({
    number: i + 1,
    count: starts.length,
    from,
    to: starts[i + 1] ?? null,
  }));
}

/** Tells whether a recipe goes in this part. */
export function isInPart({ id }: Recipe, { from, to }: DownloadPart): boolean {
  return id >= from && (to === null || id < to);
}

function byId(a: Recipe, b: Recipe): number {
  return a.id < b.id ? -1 : 1;
}

/** Counts a page of its own for each, so a little more than it will take. */
function measure(recipe: Recipe): number {
  const look = { style: "", stylePlate: () => ({ letter: "", colour: 1 }) };
  const page = writeCookbookFile("", [recipe], look);
  return new TextEncoder().encode(page).length;
}
