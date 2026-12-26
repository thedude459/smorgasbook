import Link from "next/link";
import type { ReactNode } from "react";

/** The way back, at the top of a page. */
export function BackLink({
  href,
  children,
}: {
  href: string;
  children: ReactNode;
}) {
  return (
    <p className="back">
      <Link href={href} prefetch={false}>
        <span aria-hidden="true">‹ </span>
        {children}
      </Link>
    </p>
  );
}
