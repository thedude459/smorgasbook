"use client";

import { useHasScripts } from "./use-has-scripts";

/** Prints the page, without its buttons and menus. */
export function PrintButton({ children }: { children: string }) {
  if (!useHasScripts()) return null;
  return (
    <button type="button" className="quiet" onClick={() => window.print()}>
      {children}
    </button>
  );
}
