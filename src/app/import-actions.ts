"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { openSite } from "../config/site";
import { requireSignedIn } from "../core/access";
import { AppError } from "../core/errors";
import type { ImportRef, Imports } from "../core/recipes/imports";
import type { FormState } from "../ui/form-state";
import { cleanScansAfterwards } from "./clean-scans";
import {
  readAnswers,
  readRecipeForm,
  readUpload,
  typedRecipe,
} from "./read-recipe-form";
import { field, runForm } from "./run-form";
import { getPerson } from "./visitor";

// Anyone can call these directly, whatever the pages show. The rules in
// `core/` decide whether the person may.

/** Begins an import. Its photos follow one at a time. */
export async function startImport(form: FormData): Promise<FormState> {
  return runForm("start-import", form, async () => {
    const imports = await openImports();
    const cookbookId = field(form, "cookbookId");
    return { importId: await imports.start(await getPerson(), cookbookId) };
  });
}

export async function addImportPage(form: FormData): Promise<FormState> {
  return runForm("add-import-page", form, async () => {
    // Asked first, so that a stranger's file is not even read.
    const person = requireSignedIn(await getPerson());
    const imports = await openImports();
    const position = Number(field(form, "position") || NaN);
    const file = await readUpload(form, "file");
    await imports.setPage(person, importOf(form), position, file);
    revalidate(form);
    return {};
  });
}

/** Answers at once, and goes on reading afterwards. */
export async function readImport(form: FormData): Promise<FormState> {
  return runForm("read-import", form, async () => {
    const imports = await openImports();
    const work = await imports.read(
      await getPerson(),
      importOf(form),
      pageCount(form),
    );
    after(work);
    revalidate(form);
    return {};
  });
}

export async function readImportAgain(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  return readImport(form);
}

export async function writeImport(form: FormData): Promise<FormState> {
  return runForm("write-import", form, async () => {
    const imports = await openImports();
    const ref = importOf(form);
    await imports.writeByHand(await getPerson(), ref, pageCount(form));
    revalidate(form);
    return {};
  });
}

export async function writeImportByHand(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  return writeImport(form);
}

export async function saveImported(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const result = await runForm("save-imported", form, async () => {
    const imports = await openImports();
    const ref = importOf(form);
    const recipeId = field(form, "recipeId");
    const { othersWait } = await imports.save(
      await getPerson(),
      ref,
      recipeId,
      { form: readRecipeForm(form), answers: readAnswers(form) },
    );
    revalidate(form);
    const cookbook = `/cookbooks/${ref.cookbookId}`;
    if (othersWait) return { goTo: `${cookbook}/imports/${ref.id}` };
    cleanScansAfterwards();
    return { goTo: `${cookbook}/recipes/${recipeId}` };
  });
  return { ...result, typed: typedRecipe(form) };
}

export async function leaveOutImported(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  return runForm("leave-out-imported", form, async () => {
    const imports = await openImports();
    const ref = importOf(form);
    const recipeId = field(form, "recipeId");
    const { othersWait } = await imports.leaveOut(
      await getPerson(),
      ref,
      recipeId,
    );
    cleanScansAfterwards();
    revalidate(form);
    const cookbook = `/cookbooks/${ref.cookbookId}`;
    return { goTo: othersWait ? `${cookbook}/imports/${ref.id}` : cookbook };
  });
}

export async function joinImported(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  return runForm("join-imported", form, async () => {
    const imports = await openImports();
    const ids = form.getAll("recipeId").map(String);
    await imports.join(await getPerson(), importOf(form), ids);
    revalidate(form);
    return { done: "They are one recipe now." };
  });
}

export async function removeImport(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  return runForm("remove-import", form, async () => {
    const imports = await openImports();
    const ref = importOf(form);
    await imports.remove(await getPerson(), ref);
    cleanScansAfterwards();
    revalidate(form);
    return { goTo: `/cookbooks/${ref.cookbookId}` };
  });
}

async function openImports(): Promise<Imports> {
  const { imports } = await openSite();
  if (imports) return imports;
  throw new AppError("not-found", "This site does not keep scans.");
}

function importOf(form: FormData): ImportRef {
  return { cookbookId: field(form, "cookbookId"), id: field(form, "importId") };
}

/** How many photos someone chose, if the page knows. */
function pageCount(form: FormData): number | undefined {
  const pages = field(form, "pages");
  return pages ? Number(pages) : undefined;
}

function revalidate(form: FormData): void {
  revalidatePath(`/cookbooks/${field(form, "cookbookId")}`, "layout");
}
