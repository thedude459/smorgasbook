"use client";

import { createContext, useContext } from "react";
import type { FormState } from "./form-state";

/** Tells the fields in a form what came back after it was sent. */
export const FormContext = createContext<FormState>({});

/** @returns what is wrong with a field, and what was typed in it */
export function useSent(name: string | undefined): {
  error?: string;
  typed?: string;
} {
  const { fields, typed } = useContext(FormContext);
  if (!name) return {};
  return { error: fields?.[name], typed: typed?.[name] };
}
