"use client";

import { useState, type ChangeEvent, type ReactNode } from "react";
import { FormTokenField } from "../../../../../ui/form-token";
import { addImportPage } from "../../../../import-actions";
import { PICTURES, preparePages } from "../../../prepare-picture";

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
      const pages = await preparePages(file, { maxBytes, maxPages: 1 });
      if (typeof pages === "string") setError(pages);
      else {
        const sent = new FormData(form);
        sent.set("position", String(position));
        sent.set("file", pages[0]!);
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
          accept={PICTURES}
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
