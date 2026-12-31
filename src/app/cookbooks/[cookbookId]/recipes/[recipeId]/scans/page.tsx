import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { openSite } from "../../../../../../config/site";
import { MAX_SCAN_BYTES, MAX_SCANS } from "../../../../../../core/recipes/scan";
import { Form } from "../../../../../../ui/form";
import { removeScan } from "../../../../../actions";
import { AboutRecipe } from "../about-recipe";
import { findRecipe } from "../find-recipe";
import { AddScansForm } from "./add-scans-form";

export const metadata: Metadata = { title: "The original" };

export default async function ScansPage({
  params,
}: PageProps<"/cookbooks/[cookbookId]/recipes/[recipeId]/scans">) {
  const { cookbookId, recipeId } = await params;
  const { recipe } = await findRecipe(cookbookId, recipeId);
  if (!(await openSite()).scans) notFound();
  const path = `/cookbooks/${cookbookId}/recipes/${recipeId}`;
  const { scans } = recipe;
  const fields = (
    <>
      <input type="hidden" name="cookbookId" value={cookbookId} />
      <input type="hidden" name="recipeId" value={recipeId} />
    </>
  );
  return (
    <>
      <AboutRecipe heading="The original" recipe={recipe} />
      <p>
        Keep photos of the card, both sides if need be, or a PDF. They show with
        the recipe. Guests with a link do not see them unless you say so under
        Share.
      </p>
      {scans.length < MAX_SCANS ? (
        <AddScansForm
          maxBytes={MAX_SCAN_BYTES}
          maxPages={MAX_SCANS - scans.length}
        >
          {fields}
        </AddScansForm>
      ) : (
        <p>This recipe has {MAX_SCANS} scans, the most it can have.</p>
      )}
      {scans.length > 0 && (
        <>
          <p>
            <Link href={`${path}/edit`} className="button quiet">
              Write the recipe beside it
            </Link>
          </p>
          <ul className="originals">
            {scans.map(({ id, type }, index) => (
              <li key={id}>
                <a
                  href={`${path}/scans/${id}`}
                  target="_blank"
                  className={type === "image/jpeg" ? "" : "button quiet"}
                >
                  {type === "image/jpeg" ? (
                    // Next.js would keep a copy that anyone can ask for.
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={`${path}/scans/${id}`}
                      alt={`Scan ${index + 1}`}
                      loading="lazy"
                    />
                  ) : (
                    `Scan ${index + 1}, a PDF`
                  )}
                </a>
                <details>
                  <summary>Remove scan {index + 1}</summary>
                  <p>This cannot be undone. Copies of the recipe keep it.</p>
                  <Form action={removeScan} submit="Remove this scan" danger>
                    {fields}
                    <input type="hidden" name="scanId" value={id} />
                  </Form>
                </details>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
