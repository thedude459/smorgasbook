"use client";

import { useSyncExternalStore } from "react";

const never = () => () => {};

/**
 * Tells whether the page's scripts are running yet, for showing something
 * that would do nothing without them.
 */
export function useHasScripts(): boolean {
  return useSyncExternalStore(
    never,
    () => true,
    () => false,
  );
}
