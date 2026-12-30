import type { Recipe } from "../../core/recipes/recipe";

/** The photo of a dish, if there is one (BOOK-11). */
export function DishPicture({
  path,
  recipe: { photo, content },
}: {
  /** The address of the recipe, through which the photo is asked for. */
  path: string;
  recipe: Pick<Recipe, "photo" | "content">;
}) {
  if (!photo) return null;
  return (
    // Next.js would keep a copy that anyone can ask for.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      className="dish"
      src={`${path}/scans/${photo.id}`}
      alt={`Photo of ${content.title}`}
    />
  );
}
