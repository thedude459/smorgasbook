import { AppError } from "../errors";

/** The kinds of file a scan can be. */
export type ScanType = "image/jpeg" | "application/pdf";

/** A photo or PDF of the original recipe (BOOK-6). */
export interface Scan {
  /** Also the name of its file in the scan store. */
  id: string;
  type: ScanType;
  addedAt: Date;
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

const START = 0xd8;
const END = 0xd9;
const START_OF_LINES = 0xda;

/**
 * Copies a JPEG part by part, up to its end, without its notes.
 *
 * @returns `null` if it is not a whole JPEG
 */
function keepPicture(file: Uint8Array): Uint8Array | null {
  if (file[0] !== 0xff || file[1] !== START) return null;
  const kept = [file.subarray(0, 2)];
  let hasLines = false;
  let at = 2;
  while (at + 4 <= file.length) {
    const marker = file[at + 1]!;
    // Each part starts with FF, its kind, and its length in two bytes.
    const size = 2 + file[at + 2]! * 256 + file[at + 3]!;
    if (file[at] !== 0xff || size < 4 || at + size > file.length) return null;
    const end =
      marker === START_OF_LINES ? endOfLines(file, at + size) : at + size;
    if (!isNote(marker, file.subarray(at + 4, at + size))) {
      kept.push(file.subarray(at, end));
    }
    hasLines ||= marker === START_OF_LINES;
    at = end;
    if (file[at] === 0xff && file[at + 1] === END) {
      if (!hasLines) return null;
      return Buffer.concat([...kept, file.subarray(at, at + 2)]);
    }
  }
  return null;
}

/** Finds the next part after the picture's own bytes, which have no length. */
function endOfLines(file: Uint8Array, from: number): number {
  for (let at = from; at + 1 < file.length; at += 1) {
    if (file[at] !== 0xff) continue;
    const next = file[at + 1]!;
    const isPartOfPicture =
      next === 0 || next === 0xff || (next >= 0xd0 && next <= 0xd7);
    if (!isPartOfPicture) return at;
  }
  return file.length;
}

/** Tells whether a part says something about the picture, not how to show it. */
function isNote(marker: number, content: Uint8Array): boolean {
  if (marker === 0xfe) return true;
  if (marker < 0xe0 || marker > 0xef) return false;
  const name = Buffer.from(content.subarray(0, 11)).toString("latin1");
  const isNeeded =
    (marker === 0xe0 && name.startsWith("JFIF")) ||
    (marker === 0xe2 && name === "ICC_PROFILE") ||
    (marker === 0xee && name.startsWith("Adobe"));
  return !isNeeded;
}
