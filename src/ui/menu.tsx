import { useId, type ReactNode } from "react";

/**
 * A button that opens what people need less often. The browser itself opens and
 * closes it, so it works before scripts have loaded.
 *
 * @param children - a list item with a link for each
 */
export function Menu({ children }: { children: ReactNode }) {
  const id = useId();
  return (
    <>
      <button
        type="button"
        className="quiet dots"
        popoverTarget={id}
        aria-label="More"
      >
        ⋯
      </button>
      <ul id={id} popover="auto" className="menu links">
        {children}
      </ul>
    </>
  );
}
