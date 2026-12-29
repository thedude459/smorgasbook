import type { Scan } from "../../core/recipes/scan";

/** Photos and PDFs of the original recipe, to read or check it (BOOK-6). */
export function Originals({
  path,
  scans,
  beside = false,
}: {
  /** The address of the recipe, through which each scan is asked for. */
  path: string;
  scans: Scan[];
  /** To keep them in sight while writing. */
  beside?: boolean;
}) {
  if (scans.length === 0) return null;
  const list = (
    <ul className="originals">
      {scans.map(({ id, type }, index) => {
        const name = `Original, ${index + 1} of ${scans.length}`;
        return (
          <li key={id}>
            {type === "image/jpeg" ? (
              <a href={`${path}/scans/${id}`} target="_blank">
                {/* Next.js would keep a copy that anyone can ask for. */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`${path}/scans/${id}`} alt={name} loading="lazy" />
              </a>
            ) : (
              <a href={`${path}/scans/${id}`} className="button quiet" download>
                Download the PDF ({name})
              </a>
            )}
          </li>
        );
      })}
    </ul>
  );
  if (beside) {
    return (
      <details className="beside" open>
        <summary>The original</summary>
        {list}
      </details>
    );
  }
  return (
    <section className="no-print">
      <h2>The original</h2>
      {list}
    </section>
  );
}
