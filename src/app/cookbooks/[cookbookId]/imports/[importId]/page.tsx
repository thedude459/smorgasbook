import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { BackLink } from "../../../../../ui/back-link";
import { Form } from "../../../../../ui/form";
import { removeImport } from "../../../../import-actions";
import { findImport, type FoundImport } from "./find-import";
import { FoundRecipes } from "./found-recipes";
import { ImportFields } from "./import-fields";
import { NothingFound } from "./nothing-found";
import { ReadingNow } from "./reading-now";

export const metadata: Metadata = { title: "From an old card" };

/** The photos are read after the answer, which can take minutes (QUA-5). */
export const maxDuration = 300;

/** Shows how far an import is, and what comes next. */
export default async function ImportStatePage({
  params,
}: PageProps<"/cookbooks/[cookbookId]/imports/[importId]">) {
  const { cookbookId, importId } = await params;
  const open = await findImport(cookbookId, importId);
  return (
    <>
      <BackLink href={`/cookbooks/${cookbookId}`}>
        Back to {open.cookbook.name}
      </BackLink>
      <Stage {...open} />
      <details>
        <summary>Remove these photos</summary>
        <p>
          This cannot be undone. Recipes that you saved from them stay, with
          their own photos.
        </p>
        <Form action={removeImport} submit="Remove these photos" danger>
          <ImportFields found={open.found} />
        </Form>
      </details>
    </>
  );
}

function Stage({ found, canRead }: FoundImport) {
  const { progress } = found;
  if (progress.kind === "reading") return <ReadingNow />;
  if (progress.kind !== "read" || progress.recipes.length === 0) {
    return <NothingFound found={found} canRead={canRead} />;
  }
  const [only, ...others] = progress.recipes;
  if (others.length === 0) {
    redirect(
      `/cookbooks/${found.cookbookId}/imports/${found.id}/recipes/${only!.id}`,
    );
  }
  return <FoundRecipes found={found} progress={progress} />;
}
