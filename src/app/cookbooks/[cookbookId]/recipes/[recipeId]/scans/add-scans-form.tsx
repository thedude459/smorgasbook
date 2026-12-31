"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { FormTokenField } from "../../../../../../ui/form-token";
import { useHasScripts } from "../../../../../../ui/use-has-scripts";
import { addScan } from "../../../../../actions";
import { PICTURES_AND_PDFS, prepareScans } from "../../../../prepare-picture";

/** Adds photos and PDFs one at a time, because a server takes only so much. */
export function AddScansForm({
  maxBytes,
  maxPages,
  children,
}: {
  /** For each file, once it is made ready. */
  maxBytes: number;
  /** How many more the recipe can have. */
  maxPages: number;
  children: ReactNode;
}) {
  const hasScripts = useHasScripts();
  const [doing, setDoing] = useState("");
  const [error, setError] = useState("");
  const [done, setDone] = useState("");

  async function send(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (doing) return;
    const form = event.currentTarget;
    const common = new FormData(form);
    const files = common.getAll("files") as File[];
    common.delete("files");
    setError("");
    setDone("");
    let added = 0;
    try {
      for (const [index, file] of files.entries()) {
        setDoing(`Adding ${index + 1} of ${files.length}…`);
        const room = { maxBytes, maxPages: maxPages - added };
        const scans = await prepareScans(file, room);
        const problem =
          typeof scans === "string"
            ? scans
            : await sendAll(scans, common, () => (added += 1));
        if (problem) {
          setError(`${file.name}: ${problem}`);
          break;
        }
      }
    } catch {
      setError("The connection was lost. Please try again.");
    }
    setDoing("");
    setDone(added > 0 ? `Added: ${added}.` : "");
    form.reset();
  }

  return (
    <form onSubmit={(event) => void send(event)}>
      <FormTokenField />
      {children}
      <label className="field">
        <span>Photos or a PDF</span>
        <input
          required
          multiple
          type="file"
          name="files"
          accept={PICTURES_AND_PDFS}
        />
      </label>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {/* Without scripts, a photo would be too large and tell where it was taken. */}
      <button disabled={!hasScripts} aria-disabled={doing !== ""}>
        {doing || "Add"}
      </button>
      <noscript>
        <p>Adding photos needs JavaScript, which is off in your browser.</p>
      </noscript>
      <div role="status">{done && <p>{done}</p>}</div>
    </form>
  );
}

/** @returns what went wrong, if anything did */
async function sendAll(
  scans: Blob[],
  common: FormData,
  onSent: () => void,
): Promise<string | undefined> {
  for (const scan of scans) {
    const problem = await sendOne(scan, common);
    if (problem) return problem;
    onSent();
  }
}

/** @returns what went wrong, if anything did */
async function sendOne(
  scan: Blob,
  common: FormData,
): Promise<string | undefined> {
  const form = new FormData();
  for (const [name, value] of common) form.append(name, value);
  form.append("file", scan);
  return (await addScan(form)).error;
}
