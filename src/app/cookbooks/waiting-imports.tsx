import Link from "next/link";
import type { Import } from "../../core/recipes/import";
import { countInWords } from "./count-in-words";

/** Reminds someone of the cards they still have to check (IMP-7). */
export function WaitingImports({
  path,
  waiting,
}: {
  /** The address of the cookbook. */
  path: string;
  waiting: Import[];
}) {
  if (waiting.length === 0) return null;
  return (
    <section className="panel waiting" aria-labelledby="waiting">
      <h2 id="waiting">Waiting for you</h2>
      <ul role="list" className="links">
        {waiting.map((found) => (
          <li key={found.id}>
            <Link href={`${path}/imports/${found.id}`} prefetch={false}>
              {describe(found)}
            </Link>
          </li>
        ))}
      </ul>
      <p className="note">Only you see this.</p>
    </section>
  );
}

function describe({ progress, pages }: Import): string {
  const photos = pages.length === 1 ? "one photo" : `${pages.length} photos`;
  switch (progress.kind) {
    case "adding":
      return `Go on with ${photos}`;
    case "reading":
      return `Reading ${photos}…`;
    case "failed":
      return `We could not read ${photos}`;
    case "read": {
      const left = progress.recipes.filter(({ isSaved }) => !isSaved);
      if (left.length === 0) return `We could not read ${photos}`;
      if (left.length > 1)
        return `${countInWords(left.length)} recipes to check`;
      return `Check “${left[0]!.content.title || "a recipe without a name"}”`;
    }
  }
}
