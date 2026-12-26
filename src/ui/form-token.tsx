"use client";

import { createContext, useContext, type ReactNode } from "react";

const FormToken = createContext("");

/** Gives every form on the page the token that proves it is ours. */
export function FormTokenProvider({
  token,
  children,
}: {
  token: string;
  children: ReactNode;
}) {
  return <FormToken value={token}>{children}</FormToken>;
}

/** Goes inside every form. The server refuses a form without it. */
export function FormTokenField() {
  return (
    <input type="hidden" name="csrf_token" value={useContext(FormToken)} />
  );
}
