"use client";

import { useRef, useState, type ComponentProps } from "react";
import { Field } from "./field";
import { Plate } from "./plate";
import { useHasScripts } from "./use-has-scripts";

/** A box to type in, with common answers one tap away. */
export function ChoicesField({
  choices,
  arePeople = false,
  ...field
}: ComponentProps<typeof Field> & {
  choices: string[];
  /** To show the plate of each. */
  arePeople?: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [typed, setTyped] = useState(String(field.defaultValue ?? ""));
  const hasScripts = useHasScripts();
  const start = typed.trim().toLowerCase();
  const fitting = choices.filter((choice) => {
    const each = choice.toLowerCase();
    return each.includes(start) && each !== start;
  });
  return (
    <div className="with-chips">
      <Field
        {...field}
        ref={input}
        onInput={(event) => setTyped(event.currentTarget.value)}
      />
      {hasScripts && fitting.length > 0 && (
        <div className="chips" role="group" aria-label="Suggestions">
          {fitting.slice(0, 6).map((choice) => (
            <button
              key={choice}
              type="button"
              onClick={() => {
                input.current!.value = choice;
                input.current!.focus();
                setTyped(choice);
              }}
            >
              {arePeople && <Plate name={choice} />}
              {choice}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
