import { readRow, type Row } from "../../core/recipes/rows";

/** A row with a name of its own, so that React can follow it when it moves. */
export interface OpenRow extends Row {
  key: number;
}

/** Where the cursor goes after a change. */
export interface Cursor {
  key: number;
  at: "start" | "end";
}

let lastKey = 0;
/** Gives a row its key. */
export const open = (row: Row): OpenRow => ({ ...row, key: ++lastKey });
/** Reads what is stored, or was typed in one large box. */
export const openLines = (text: string) =>
  text
    .split(/\r?\n/)
    .filter((line) => line.trim() !== "")
    .map((line) => open(readRow(line.trim())));
export const emptyRow = () => open({ text: "", isHeading: false });

/**
 * Changes the text of a row. New lines in it, from Enter or from a pasted
 * list, begin new rows.
 */
export function typeIn(
  rows: OpenRow[],
  index: number,
  text: string,
): [OpenRow[], Cursor | null] {
  const row = rows[index]!;
  const replaceWith = (...some: OpenRow[]) => rows.toSpliced(index, 1, ...some);
  const parts = text.split(/\r?\n/);
  if (parts.length === 1) return [replaceWith({ ...row, text }), null];

  const written = parts.map((part) => part.trim()).filter(Boolean);
  // Enter adds one character at most, or replaces what was selected.
  const isEnter = parts.length === 2 && text.length <= row.text.length + 1;
  if (isEnter) {
    // Nothing to go on from
    if (written.length === 0) return [rows, null];
    const next = rows[index + 1];
    if (!parts[1]!.trim() && next?.text === "") {
      return [rows, { key: next.key, at: "start" }];
    }
    const after = open({ text: parts[1]!.trim(), isHeading: false });
    return [
      replaceWith({ ...row, text: parts[0]!.trim() }, after),
      { key: after.key, at: "start" },
    ];
  }
  const [first = "", ...others] = written;
  const added = others.map((part) => open(readRow(part)));
  const head = row.isHeading
    ? { text: first, isHeading: true }
    : readRow(first);
  const all = [{ ...head, key: row.key }, ...added];
  return [replaceWith(...all), { key: all.at(-1)!.key, at: "end" }];
}
