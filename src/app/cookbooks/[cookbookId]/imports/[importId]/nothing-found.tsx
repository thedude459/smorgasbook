import type { Import } from "../../../../../core/recipes/import";
import { MAX_SCAN_BYTES } from "../../../../../core/recipes/scan";
import { Form } from "../../../../../ui/form";
import { readImportAgain, writeImportByHand } from "../../../../import-actions";
import { describeProblem } from "./describe-problem";
import { ImportFields } from "./import-fields";
import { TakeAgain } from "./take-again";

/** What to do with photos that gave no recipe, or were never read (IMP-8). */
export function NothingFound({
  found,
  canRead,
}: {
  found: Import;
  canRead: boolean;
}) {
  const { pages, progress, cookbookId, id } = found;
  const isNew = progress.kind === "adding";
  return (
    <>
      <h1>{isNew ? "Your photos are here" : "We could not read this one"}</h1>
      <p>
        {progress.kind === "failed" && progress.message}
        {progress.kind === "read" &&
          "We found no recipe on it. Another photo may help: lay the card flat, near a window, and fill the picture with it."}
        {isNew && "Nothing was read yet."}
      </p>
      <ol role="list" className="photos">
        {pages.map((page, index) => (
          <li key={page.id}>
            <a
              href={`/cookbooks/${cookbookId}/imports/${id}/scans/${page.id}`}
              target="_blank"
            >
              {/* Next.js would keep a copy that anyone can ask for. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={`/cookbooks/${cookbookId}/imports/${id}/scans/${page.id}`}
                alt={`Photo ${index + 1}`}
              />
            </a>
            {describeProblem(progress, page.id)}
            <TakeAgain position={index} maxBytes={MAX_SCAN_BYTES}>
              <ImportFields found={found} />
            </TakeAgain>
          </li>
        ))}
      </ol>
      {pages.length > 0 && (
        <>
          {canRead && (
            <Form
              action={readImportAgain}
              submit={isNew ? "Read it" : "Read it again"}
            >
              <ImportFields found={found} />
            </Form>
          )}
          <p>
            Nothing is lost. Your photos are kept, and will be beside you while
            you write.
          </p>
          <Form
            action={writeImportByHand}
            submit="Write it yourself"
            quiet={canRead}
          >
            <ImportFields found={found} />
          </Form>
        </>
      )}
    </>
  );
}
