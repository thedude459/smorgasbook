"use client";

import { useRef, useState, type ReactNode } from "react";
import type { Doubt } from "../../core/recipes/doubt";
import { readRow } from "../../core/recipes/rows";
import { MarksContext } from "../../ui/form-context";
import { useHasScripts } from "../../ui/use-has-scripts";
import { CardStrip } from "./card-strip";
import { countInWords } from "./count-in-words";

const names: Record<Doubt["field"], string> = {
  title: "The name",
  fromPerson: "Whose recipe it is",
  description: "The story",
  servings: "Servings",
  prepTime: "Preparation time",
  cookTime: "Cooking time",
  ingredients: "An ingredient",
  steps: "A step",
  notes: "The notes",
};

/** What someone chose for one doubt. */
interface Choice {
  /** "right", the place of another reading, or "other". */
  answer: string;
  /** What the form says now, to find it again if they change their mind. */
  text: string;
}

/**
 * Asks about each reading that was in doubt, and marks its line in the form
 * until it is checked (IMP-6). Choosing another reading writes it in the form.
 * Without scripts, the server does so.
 */
export function Doubts({
  doubts,
  path,
  children,
}: {
  doubts: Doubt[];
  /** The address through which the originals are asked for. */
  path: string;
  /** The form's own fields. */
  children: ReactNode;
}) {
  const hasScripts = useHasScripts();
  const form = useRef<HTMLDivElement>(null);
  const [choices, setChoices] = useState<Record<number, Choice>>({});
  const open = doubts.filter((_, index) => !choices[index]);
  const marks: Record<string, string[]> = {};
  for (const { field, text } of open) (marks[field] ??= []).push(text);

  const choose = (index: number, answer: string) => {
    const { field, text, otherReadings } = doubts[index]!;
    const before = choices[index]?.text ?? text;
    const wanted =
      answer === "right" ? text : (otherReadings[Number(answer)] ?? before);
    const box = form.current && findBox(form.current, field, before);
    if (box && wanted !== before) typeInto(box, readRow(wanted).text);
    if (answer === "other") box?.focus();
    setChoices({ ...choices, [index]: { answer, text: wanted } });
  };

  return (
    <MarksContext value={marks}>
      {doubts.length > 0 && (
        <section className="panel doubts" aria-labelledby="doubts">
          <div role="status">
            <h2 id="doubts">{describe(open.length, doubts.length)}</h2>
          </div>
          <p>
            {open.length > 0
              ? "Please look at the card and choose. You can also save now. What you have not checked stays marked."
              : "Thank you. You can still change your mind."}
          </p>
          {doubts.map(({ field, text, otherReadings, place }, index) => {
            const answers = [
              { answer: "right", says: text },
              ...otherReadings.map((says, k) => ({ answer: String(k), says })),
            ];
            return (
              <fieldset key={index} className="options">
                <legend>{names[field]}: what does the card say?</legend>
                {place && (
                  <CardStrip
                    src={`${path}/scans/${place.scanId}`}
                    top={place.top}
                    bottom={place.bottom}
                  />
                )}
                {answers.map(({ answer, says }) => (
                  <label key={answer}>
                    <input
                      type="radio"
                      name={`doubt-${index}`}
                      // Once written in the form, the form alone counts.
                      value={hasScripts ? "right" : answer}
                      checked={
                        hasScripts
                          ? choices[index]?.answer === answer
                          : undefined
                      }
                      onChange={() => choose(index, answer)}
                    />
                    <span>{says ? readRow(says).text : "Nothing"}</span>
                  </label>
                ))}
                <label>
                  <input
                    type="radio"
                    name={`doubt-${index}`}
                    value="other"
                    checked={
                      hasScripts
                        ? choices[index]?.answer === "other"
                        : undefined
                    }
                    onChange={() => choose(index, "other")}
                  />
                  <span>Something else, which I will write myself</span>
                </label>
              </fieldset>
            );
          })}
        </section>
      )}
      <div ref={form}>{children}</div>
    </MarksContext>
  );
}

function describe(open: number, all: number): string {
  if (open === 0) return all === 1 ? "It is checked" : "All are checked";
  if (open < all) return `${countInWords(open)} more to check`;
  return open === 1
    ? "One thing was hard to read"
    : `${countInWords(open)} things were hard to read`;
}

type Box = HTMLInputElement | HTMLTextAreaElement;

/** Finds the box that says this. A list has one for each line. */
function findBox(form: Element, field: string, text: string): Box | null {
  const box = form.querySelector<Box>(`[name="${field}"]`);
  if (box?.type !== "hidden") return box;
  const lines = box.closest("fieldset")!.querySelectorAll("textarea");
  return [...lines].find((line) => line.value === readRow(text).text) ?? null;
}

/** Changes a box as if someone had typed in it, so that React notices. */
function typeInto(box: Box, text: string): void {
  const kind = Object.getPrototypeOf(box) as object;
  Object.getOwnPropertyDescriptor(kind, "value")!.set!.call(box, text);
  box.dispatchEvent(new Event("input", { bubbles: true }));
}
