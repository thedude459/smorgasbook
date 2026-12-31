"use client";

import { useState } from "react";
import { complete } from "../../core/recipes/complete";
import { Mark } from "../../ui/field";
import type { OpenRow } from "./open-rows";

const FRACTIONS = ["½", "⅓", "¼", "¾", "⅔"];

/** One row of a list, with what can be done to it. */
export function RowBox({
  row,
  label,
  number,
  error,
  isMarked,
  words,
  isActive,
  isFirst,
  isLast,
  onFocus,
  onType,
  onRemove,
  onMove,
}: {
  row: OpenRow;
  /** Such as "Ingredient 2". */
  label: string;
  /** Shown in front, or `null` for none. */
  number: number | null;
  /** The id of the text that says what is wrong. */
  error: string | undefined;
  /** Whether it was hard to read, and nobody has checked it. */
  isMarked: boolean;
  words: string[];
  /** Whether it was the last one someone typed in. */
  isActive: boolean;
  isFirst: boolean;
  isLast: boolean;
  onFocus: () => void;
  onType: (text: string) => void;
  onRemove: () => void;
  onMove: (by: -1 | 1) => void;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [cursor, setCursor] = useState(0);
  const offers = isActive ? complete(row.text.slice(0, cursor), words) : [];
  const areaId = `row-${row.key}`;
  const insert = (text: string, length = 0) => {
    const area = document.getElementById(areaId) as HTMLTextAreaElement;
    area.focus();
    const at = area.selectionEnd;
    area.setRangeText(text, at - length, at, "end");
    onType(area.value);
    setCursor(area.selectionEnd);
  };
  return (
    <li className={row.isHeading ? "heading" : ""}>
      <div className="row">
        {number !== null && (
          <span className="number" aria-hidden="true">
            {number}
          </span>
        )}
        {/* The copy of the text makes the box as high as it needs to be. */}
        <span className="grow" data-text={row.text}>
          <textarea
            id={areaId}
            data-row={row.key}
            rows={1}
            value={row.text}
            aria-label={label}
            aria-invalid={error ? true : undefined}
            aria-describedby={
              [error, isMarked && `${areaId}-mark`].filter(Boolean).join(" ") ||
              undefined
            }
            placeholder={row.isHeading ? "For the sauce" : undefined}
            enterKeyHint="next"
            onFocus={onFocus}
            onSelect={(event) => setCursor(event.currentTarget.selectionEnd)}
            onChange={(event) => {
              setCursor(event.target.selectionEnd);
              onType(event.target.value);
            }}
            onKeyDown={(event) => {
              if (event.key !== "Backspace" || row.text !== "") return;
              if (event.nativeEvent.isComposing || (isFirst && isLast)) return;
              event.preventDefault();
              onRemove();
            }}
          />
        </span>
        <button
          type="button"
          className="more"
          aria-label={`Move or remove ${label.toLowerCase()}`}
          aria-expanded={isOpen}
          onClick={() => setIsOpen(!isOpen)}
        >
          ⋯
        </button>
      </div>
      {isMarked && <Mark id={`${areaId}-mark`} />}
      {isActive && words.length > 0 && (
        <div className="chips" role="group" aria-label="Suggestions">
          {offers.map(({ word, rest }) => (
            <button key={word} type="button" onClick={() => insert(`${rest} `)}>
              {word}
            </button>
          ))}
          {offers.length === 0 &&
            FRACTIONS.map((fraction) => (
              // Left out of the Tab order: with a keyboard, 1/2 is quicker.
              <button
                key={fraction}
                type="button"
                tabIndex={-1}
                onClick={() => insert(fraction)}
              >
                {fraction}
              </button>
            ))}
        </div>
      )}
      {isOpen && (
        <div className="chips">
          <button type="button" disabled={isFirst} onClick={() => onMove(-1)}>
            Move up
          </button>
          <button type="button" disabled={isLast} onClick={() => onMove(1)}>
            Move down
          </button>
          <button type="button" onClick={onRemove}>
            Remove
          </button>
        </div>
      )}
    </li>
  );
}
