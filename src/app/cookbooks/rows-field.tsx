"use client";

import { useEffect, useId, useRef, useState } from "react";
import { readRow, writeRow } from "../../core/recipes/rows";
import { TextArea } from "../../ui/field";
import { useMarks, useSent } from "../../ui/form-context";
import {
  emptyRow,
  open,
  openLines,
  typeIn,
  type Cursor,
  type OpenRow,
} from "./open-rows";
import { RowBox } from "./row-box";

/** What a list is called, and one thing in it. */
interface Names {
  /** Such as "What goes in?". */
  label: string;
  /** Such as "Ingredient". */
  one: string;
  hint: string;
}

/**
 * A list to write row by row (BOOK-12). Until the page's scripts have loaded,
 * it is one large box with a line for each, which sends the same.
 */
export function RowsField({
  name,
  defaultValue = "",
  words = [],
  isNumbered = false,
  ...names
}: Names & {
  name: string;
  defaultValue?: string;
  /** What to offer while someone types. */
  words?: string[];
  isNumbered?: boolean;
}) {
  const plain = useRef<HTMLTextAreaElement>(null);
  const [rows, setRows] = useState<OpenRow[] | null>(null);
  const [cursor, setCursor] = useState<Cursor | null>(null);
  useEffect(() => {
    const box = plain.current;
    if (!box) return;
    // From the box itself, because someone may have typed in it already.
    const found = openLines(box.value);
    if (found.length === 0) found.push(emptyRow());
    setRows(found);
    if (document.activeElement === box) {
      setCursor({ key: found.at(-1)!.key, at: "end" });
    }
  }, []);

  if (!rows) {
    return (
      <TextArea
        ref={plain}
        label={names.label}
        name={name}
        defaultValue={defaultValue}
        maxLength={20_000}
        hint={`${names.hint}. Begin a line with # for a heading`}
      />
    );
  }
  return (
    <Rows
      {...{ name, names, rows, words, isNumbered, cursor }}
      onChange={(next, to) => {
        setRows(next);
        setCursor(to);
      }}
    />
  );
}

function Rows({
  name,
  names,
  rows,
  words,
  isNumbered,
  cursor,
  onChange,
}: {
  name: string;
  names: Names;
  rows: OpenRow[];
  words: string[];
  isNumbered: boolean;
  cursor: Cursor | null;
  onChange: (rows: OpenRow[], cursor: Cursor | null) => void;
}) {
  const id = useId();
  const { error } = useSent(name);
  const marks = useMarks(name).map((line) => readRow(line).text);
  const [active, setActive] = useState<number | null>(null);
  const [removed, setRemoved] = useState<{ row: OpenRow; at: number } | null>(
    null,
  );
  const box = useRef<HTMLFieldSetElement>(null);
  useEffect(() => {
    if (!cursor) return;
    const area = box.current?.querySelector<HTMLTextAreaElement>(
      `[data-row="${cursor.key}"]`,
    );
    area?.focus();
    const at = cursor.at === "end" ? (area?.value.length ?? 0) : 0;
    area?.setSelectionRange(at, at);
  }, [cursor]);

  const add = (isHeading: boolean) => {
    const last = rows.at(-1);
    // An empty row at the end is used, not left behind.
    const kept = last?.text.trim() === "" ? rows.slice(0, -1) : rows;
    const row = open({ text: "", isHeading });
    onChange([...kept, row], { key: row.key, at: "end" });
  };
  const type = (index: number, text: string) => {
    const [next, to] = typeIn(rows, index, text);
    onChange(next, to);
  };
  const remove = (index: number) => {
    const row = rows[index]!;
    const left = rows.filter((each) => each !== row);
    if (left.length === 0) left.push(emptyRow());
    setRemoved(row.text.trim() ? { row, at: index } : null);
    const near = left[Math.max(0, index - 1)]!;
    onChange(left, { key: near.key, at: "end" });
  };
  const move = (index: number, by: -1 | 1) => {
    const next = [...rows];
    [next[index], next[index + by]] = [next[index + by]!, next[index]!];
    onChange(next, null);
  };

  let count = 0;
  return (
    <fieldset className="rows" ref={box} aria-describedby={`${id}-hint`}>
      <legend>{names.label}</legend>
      <p className="note" id={`${id}-hint`}>
        {names.hint}. Press Enter for the next one, or paste a whole list.
      </p>
      <input
        type="hidden"
        name={name}
        value={rows.map(writeRow).filter(Boolean).join("\n")}
      />
      <ul role="list">
        {rows.map((row, index) => {
          if (!row.isHeading) count++;
          return (
            <RowBox
              key={row.key}
              row={row}
              label={row.isHeading ? "Heading" : `${names.one} ${count}`}
              number={isNumbered && !row.isHeading ? count : null}
              error={index === 0 && error ? `${id}-error` : undefined}
              isMarked={marks.includes(row.text)}
              words={row.isHeading ? [] : words}
              isActive={active === row.key}
              isFirst={index === 0}
              isLast={index === rows.length - 1}
              onFocus={() => setActive(row.key)}
              onType={(text) => type(index, text)}
              onRemove={() => remove(index)}
              onMove={(by) => move(index, by)}
            />
          );
        })}
      </ul>
      {error && (
        <p className="error" id={`${id}-error`}>
          {error}
        </p>
      )}
      <div role="status">
        {removed && (
          <p className="error undo">
            Removed “{shorten(removed.row.text)}”.
            <button
              type="button"
              className="quiet"
              onClick={() => {
                const next = rows.filter((row) => row.text.trim() !== "");
                next.splice(removed.at, 0, removed.row);
                setRemoved(null);
                onChange(next, { key: removed.row.key, at: "end" });
              }}
            >
              Undo
            </button>
          </p>
        )}
      </div>
      <div className="actions">
        <button type="button" className="quiet" onClick={() => add(false)}>
          + Add {names.one.toLowerCase()}
        </button>
        <button type="button" className="quiet" onClick={() => add(true)}>
          + Add heading
        </button>
      </div>
    </fieldset>
  );
}

function shorten(text: string): string {
  return text.length > 40 ? `${text.slice(0, 40).trim()}…` : text;
}
