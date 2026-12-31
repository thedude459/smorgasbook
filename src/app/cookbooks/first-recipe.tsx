import Link from "next/link";
import type { ReactNode } from "react";

/** Three ways to start an empty cookbook, all of them easy (BOOK-19). */
export function FirstRecipe({
  path,
  keepsScans,
  isAlone,
}: {
  /** The address of the cookbook. */
  path: string;
  keepsScans: boolean;
  /** Whether they are in no family yet. */
  isAlone: boolean;
}) {
  return (
    <>
      <h2>What goes in first?</h2>
      <ul role="list" className="recipes starts">
        <Start
          href={`${path}/new`}
          title="The one everybody asks for"
          drawing="M10 22h20a10 8 0 0 1-20 0zM15 17c-2-3 2-4 0-7M20 17c-2-3 2-4 0-7M25 17c-2-3 2-4 0-7"
        >
          The dish your family would miss most.
        </Start>
        <Start
          href={keepsScans ? `${path}/import` : `${path}/new`}
          title="The one on an old card"
          drawing="M9 12h22v16H9zM13 17h14M13 22h9"
        >
          {keepsScans
            ? "Start with a photo of it, handwriting and all."
            : "Write it down before the ink fades."}
        </Start>
        <Start
          href={`${path}/new?start=tradition`}
          title="The start of a tradition"
          drawing="M20 31V18M20 22c-6 0-9-3-9-9 6 0 9 3 9 9zM20 19c0-5 3-8 8-8 0 5-3 8-8 8z"
        >
          Something new that you want to make again next year.
        </Start>
      </ul>
      {isAlone && (
        <p>
          Cooking with others? <Link href="/families">Start a family</Link>, and
          everyone adds to one cookbook.
        </p>
      )}
    </>
  );
}

function Start({
  href,
  title,
  drawing,
  children,
}: {
  href: string;
  title: string;
  /** The lines of a small picture, 40 wide and high. */
  drawing: string;
  children: ReactNode;
}) {
  return (
    <li>
      <Link href={href} prefetch={false}>
        <svg viewBox="0 0 40 40" aria-hidden="true">
          <circle cx="20" cy="20" r="18.75" />
          <path d={drawing} />
        </svg>
        <span>
          <strong>{title}</strong>
          <span className="story">{children}</span>
        </span>
      </Link>
    </li>
  );
}
