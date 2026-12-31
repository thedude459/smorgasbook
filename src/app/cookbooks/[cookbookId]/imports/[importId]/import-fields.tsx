import type { Import } from "../../../../../core/recipes/import";

/** Tells a form which import it is about. */
export function ImportFields({ found: { cookbookId, id } }: { found: Import }) {
  return (
    <>
      <input type="hidden" name="cookbookId" value={cookbookId} />
      <input type="hidden" name="importId" value={id} />
    </>
  );
}
