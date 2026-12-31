import { drawPdf } from "./draw-pdf";
import { openPicture } from "./open-picture";

/** Large enough to read handwriting, and for the AI models that will. */
const SCAN_SIDE = 2576;

/** Large enough for a photo as wide as a recipe. */
const PHOTO_SIDE = 1600;

/** For lists, also on a sharp screen. */
const SMALL_SIDE = 320;

const CANNOT_OPEN =
  "This photo cannot be opened here. Try another browser, or save it as a JPEG first.";

const TOO_LARGE = "This file is too large. It can have 4 MB at most.";

/** What the browser asks people to choose. Windows knows HEIC only by name. */
export const PICTURES = "image/*,.heic,.heif";
export const PICTURES_AND_PDFS = `${PICTURES},application/pdf`;

/** How much a server takes. */
interface Limits {
  /** For each file, once it is made ready. */
  maxBytes: number;
  maxPages: number;
}

/**
 * Makes photos and the pages of a PDF ready to be read: as pictures that are
 * smaller, the right way up, and without notes such as where they were taken.
 *
 * @returns a picture for each page, or what is wrong with this file
 */
export async function preparePages(
  file: File,
  { maxBytes, maxPages }: Limits,
): Promise<Blob[] | string> {
  if (isPdf(file)) return drawPdf(file, maxPages, SCAN_SIDE);
  const picture = await shrink(file, SCAN_SIDE);
  if (!picture) return CANNOT_OPEN;
  return picture.size > maxBytes ? TOO_LARGE : [picture];
}

/**
 * Makes an original ready to be kept. A PDF stays as it is, with its pages as
 * pictures after it. One that is too large leaves only its pages, and one
 * whose pages cannot be shown is kept by itself.
 *
 * @returns the files to send, or what is wrong with this one
 */
export async function prepareScans(
  file: File,
  limits: Limits,
): Promise<Blob[] | string> {
  const isKept = isPdf(file) && file.size <= limits.maxBytes;
  // It takes one of the places itself.
  const maxPages = limits.maxPages - (isKept ? 1 : 0);
  const pages = await preparePages(file, { ...limits, maxPages });
  if (!isKept) return pages;
  return typeof pages === "string" ? [file] : [file, ...pages];
}

function isPdf(file: File): boolean {
  return file.type === "application/pdf";
}

/**
 * Makes a photo of a dish ready to send, with a small copy.
 *
 * @returns both, or what is wrong with this photo
 */
export async function preparePhoto(
  file: Blob,
): Promise<{ photo: Blob; small: Blob } | string> {
  const [photo, small] = [
    await shrink(file, PHOTO_SIDE),
    await shrink(file, SMALL_SIDE),
  ];
  return photo && small ? { photo, small } : CANNOT_OPEN;
}

async function shrink(photo: Blob, longestSide: number): Promise<Blob | null> {
  const picture = await openPicture(photo);
  if (!picture) return null;
  const { width, height } = picture;
  const scale = Math.min(1, longestSide / Math.max(width, height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const context = canvas.getContext("2d");
  if (!context) return null;
  // A JPEG cannot be see-through, and would turn black there.
  context.fillStyle = "white";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(picture, 0, 0, canvas.width, canvas.height);
  picture.close();
  return new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
}
