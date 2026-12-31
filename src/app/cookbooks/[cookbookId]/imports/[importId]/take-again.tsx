"use client";

import { useState, type ChangeEvent, type ReactNode } from "react";
import { FormTokenField } from "../../../../../ui/form-token";
import { addImportPage } from "../../../../import-actions";
import { preparePage } from "../../../prepare-picture";

/** Puts another photo in place of one. */
export function TakeAgain({
  position,
  maxBytes,
  children,
}: {
  /** Counted from 0. */
  position: number;
  maxBytes: number;
  children: ReactNode;
}) {
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState("");

  async function replace(event: ChangeEvent<HTMLInputElement>): Promise<void> {
    const { files, form } = event.target;
    const file = files?.[0];
    if (!file || !form) return;
    setError("");
    setIsSending(true);
    try {
      const page = await preparePage(file, maxBytes);
      if (typeof page === "string") setError(page);
      else {
        const sent = new FormData(form);
        sent.set("position", String(position));
        sent.set("file", page);
        setError((await addImportPage(sent)).error ?? "");
      }
    } catch {
      setError("The connection was lost. Please try again.");
    }
    form.reset();
    setIsSending(false);
  }

  return (
    <form>
      <FormTokenField />
      {children}
      <label className="button quiet choose">
        {isSending ? "One moment…" : `Take photo ${position + 1} again`}
        <input
          type="file"
          accept="image/*"
          disabled={isSending}
          onChange={(event) => void replace(event)}
        />
      </label>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
    </form>
  );
}
