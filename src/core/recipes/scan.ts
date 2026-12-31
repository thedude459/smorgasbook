import { AppError } from "../errors.ts";

/** The kinds of file a scan can be. */
export type ScanType = "image/jpeg" | "application/pdf";

/** A photo or PDF of the original recipe (BOOK-6). */
export interface Scan {
  /** Also the name of its file in the scan store. */
  id: string;
  type: ScanType;
  addedAt: Date;
  /** Of the file, to know the same one again. */
  hash: string;
}

/** The largest scan, in bytes. Vercel accepts little more than this. */
export const MAX_SCAN_BYTES = 4_000_000;

/** The most scans with one recipe (BOOK-17). */
export const MAX_SCANS = 20;

/**
 * Checks a file by what is in it, because its name and type can be made up.
 *
 * A photo loses everything but the picture. Phones also write down where it
 * was taken, which guests should not learn. A PDF is kept unchanged.
 *
 * @throws AppError of the kind `invalid-input` if it cannot be a scan
 */
export function readScan(file: Uint8Array): {
  type: ScanType;
  file: Uint8Array;
} {
  if (file.length > MAX_SCAN_BYTES) {
    throw new AppError(
      "invalid-input",
      "This file is too large. It can have 4 MB at most.",
    );
  }
  if (Buffer.from(file.subarray(0, 5)).toString("latin1") === "%PDF-") {
    return { type: "application/pdf", file };
  }
  const picture = keepPicture(file);
  if (picture) return { type: "image/jpeg", file: picture };
  throw new AppError(
    "invalid-input",
    "This file cannot be used. Choose a photo or a PDF.",
  );
}

/** The largest photo of a dish. Our pages send far smaller ones. */
export const MAX_PHOTO_BYTES = 3_000_000;

/** The largest small copy of one. */
export const MAX_SMALL_PHOTO_BYTES = 200_000;

/**
 * Checks a photo of a dish in the same way, and drops its notes.
 *
 * @throws AppError of the kind `invalid-input` if it cannot be used
 */
export function readPhoto(file: Uint8Array, maxBytes: number): Uint8Array {
  const picture = file.length <= maxBytes ? keepPicture(file) : null;
  if (picture) return picture;
  throw new AppError(
    "invalid-input",
    "This photo cannot be used. Please choose another one.",
  );
}

const START = 0xd8;
const END = 0xd9;
const LINES = 0xda;

/**
 * Copies a JPEG part by part, up to its end, without its notes.
 *
 * @returns `null` if it is not a whole JPEG
 */
function keepPicture(file: Uint8Array): Uint8Array | null {
  if (file[0] !== 0xff || file[1] !== START) return null;
  const kept: Uint8Array[] = [file.subarray(0, 2)];
  let hasLines = false;
  let at = 2;
  while (at + 1 < file.length) {
    if (file[at] !== 0xff) return null;
    const marker = file[at + 1]!;
    if (marker === 0xff) {
      // Any number of these may come before a part.
      at += 1;
    } else if (marker === END) {
      if (!hasLines) return null;
      return Buffer.concat([...kept, Buffer.from([0xff, END])]);
    } else {
      // Each part has its kind, then its length in two bytes.
      const size = file[at + 2]! * 256 + file[at + 3]!;
      const next = at + 2 + size;
      if (!(size >= 2 && next <= file.length)) return null;
      const content = keepContent(marker, file.subarray(at + 4, next));
      if (content) kept.push(toPart(marker, content));
      at = next;
      if (marker === LINES) {
        hasLines = true;
        at = endOfLines(file, next);
        kept.push(file.subarray(next, at));
      }
    }
  }
  return null;
}

function toPart(marker: number, content: Uint8Array): Uint8Array {
  const size = content.length + 2;
  const start = Buffer.from([0xff, marker, size >> 8, size & 0xff]);
  return Buffer.concat([start, content]);
}

/** Finds the next part after the picture's own bytes, which have no length. */
function endOfLines(file: Uint8Array, from: number): number {
  for (let at = from; at + 1 < file.length; at += 1) {
    if (file[at] !== 0xff) continue;
    const next = file[at + 1]!;
    const isPartOfPicture = next === 0 || (next >= 0xd0 && next <= 0xd7);
    if (!isPartOfPicture) return at;
  }
  return file.length;
}

/**
 * Keeps only what is needed to show the picture, so that a kind of note we do
 * not know is dropped too.
 *
 * @returns `null` for a part to leave out
 */
function keepContent(marker: number, content: Uint8Array): Uint8Array | null {
  // How the picture is stored: its size, tables, and where its lines begin
  const isPicture =
    (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc8) ||
    (marker >= LINES && marker <= 0xdd);
  if (isPicture) return content;
  const name = Buffer.from(content.subarray(0, 11)).toString("latin1");
  if (marker === 0xe0 && name.startsWith("JFIF\0") && content.length >= 14) {
    // Ends with the size of a small copy of the picture, and the copy itself.
    return Buffer.concat([content.subarray(0, 12), Buffer.from([0, 0])]);
  }
  if (marker === 0xe2 && name === "ICC_PROFILE") return content;
  if (marker === 0xee && name.startsWith("Adobe") && content.length >= 12) {
    return content.subarray(0, 12);
  }
  return null;
}
