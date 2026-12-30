"use client";

import { useState } from "react";
import { Form } from "../../../../ui/form";
import type { FormState } from "../../../../ui/form-state";
import { useHasScripts } from "../../../../ui/use-has-scripts";
import { addScan, restoreCookbook, savePhoto } from "../../../actions";
import { preparePhoto } from "../../prepare-picture";
import type { OpenZip } from "./open-zip";

type FileToRestore = NonNullable<FormState["scans"]>[number];

const isZip = (file: File) => /\.zip$/i.test(file.name);

/**
 * Restores a downloaded cookbook. A zip is taken apart here, because it can be
 * far larger than what a server takes at once. Before the page's scripts have
 * loaded, only the web page inside it can be restored.
 */
export function RestoreForm({
  cookbookId,
  maxPageBytes,
  maxScanBytes,
}: {
  cookbookId: string;
  maxPageBytes: number;
  maxScanBytes: number;
}) {
  const hasScripts = useHasScripts();
  const [progress, setProgress] = useState("");

  async function restore(state: FormState, form: FormData): Promise<FormState> {
    const file = form.get("file") as File;
    let zip: OpenZip | null = null;
    if (isZip(file)) {
      // Loaded only when needed, because it is large.
      const { openZip } = await import("./open-zip");
      zip = await openZip(file, maxPageBytes, maxScanBytes);
      if (!zip)
        return {
          error: "This zip file is not a cookbook, or its page is too large.",
        };
      form.set("file", zip.page);
    }
    const { scans = [], ...result } = await restoreCookbook(state, form);
    if (result.error || scans.length === 0) return result;
    if (!zip) {
      return {
        done: `${result.done} The photos and PDFs are not in this file. To add them, choose the zip file it came in.`,
      };
    }
    const problem = await sendScans(form, zip, scans);
    setProgress("");
    if (problem) return { error: `${result.done} ${problem}` };
    return {
      done: `${result.done} Photos and PDFs restored: ${scans.length}.`,
    };
  }

  /** @returns what to tell the person if some could not be restored */
  async function sendScans(
    form: FormData,
    zip: OpenZip,
    scans: FileToRestore[],
  ): Promise<string | null> {
    let sent = 0;
    let failedInARow = 0;
    let reason = "";
    for (const [i, scan] of scans.entries()) {
      setProgress(`Photo or PDF ${i + 1} of ${scans.length}…`);
      const problem = await sendScan(form, zip, scan);
      if (!problem) {
        sent += 1;
        failedInARow = 0;
        continue;
      }
      reason = problem;
      failedInARow += 1;
      // One bad scan must not keep the others out, but a limit or a lost
      // connection stops them all.
      if (failedInARow === 3) break;
    }
    if (sent === scans.length) return null;
    return `But only ${sent} of ${scans.length} photos and PDFs were restored. ${reason} You can choose the same file again later, to add what is missing.`;
  }

  return (
    <Form
      action={hasScripts ? restore : restoreCookbook}
      submit="Restore from this file"
    >
      <input type="hidden" name="cookbookId" value={cookbookId} />
      <label className="field">
        <span>The downloaded file</span>
        <input
          required
          type="file"
          name="file"
          accept=".html,.zip,text/html,application/zip"
          onChange={({ currentTarget: input }) => {
            // Here too, because the server cuts off a large upload unexplained.
            const file = input.files?.[0];
            const isTooLarge = file && !isZip(file) && file.size > maxPageBytes;
            input.setCustomValidity(
              isTooLarge ? "This file is too large." : "",
            );
            input.reportValidity();
          }}
        />
      </label>
      <div role="status">{progress && <p>{progress}</p>}</div>
    </Form>
  );
}

/** @returns what went wrong, or `null` */
async function sendScan(
  form: FormData,
  zip: OpenZip,
  { recipeId, path, isPhoto }: FileToRestore,
): Promise<string | null> {
  const scan = await zip.readScan(path);
  if (!scan) return "One is missing from the file, or damaged.";
  try {
    const common = withRecipe(form, recipeId);
    if (isPhoto) return await sendPhoto(common, scan);
    common.set("file", scan);
    return (await addScan(common)).error ?? null;
  } catch {
    // The server never throws here, so it was not reached.
    return "The connection was lost.";
  }
}

async function sendPhoto(form: FormData, photo: Blob): Promise<string | null> {
  const ready = await preparePhoto(photo);
  if (typeof ready === "string") return ready;
  // It was made ready before, and would lose a little each time.
  form.set("photo", photo);
  form.set("small", ready.small);
  // Leaves a recipe alone that has one by now.
  form.set("restoring", "yes");
  return (await savePhoto({}, form)).error ?? null;
}

function withRecipe(common: FormData, recipeId: string): FormData {
  const form = new FormData();
  for (const name of ["csrf_token", "cookbookId"]) {
    form.set(name, common.get(name)!);
  }
  form.set("recipeId", recipeId);
  return form;
}
