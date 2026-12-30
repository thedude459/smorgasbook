import type { ReactNode } from "react";

/** A checked tablecloth across the whole page, with something on it. */
export function Table({ children }: { children: ReactNode }) {
  return <div className="cloth">{children}</div>;
}

/** The name of a page on a label, as on a jar of jam. */
export function JarLabel({
  title,
  children,
}: {
  title: string;
  /** One short line under it. */
  children?: ReactNode;
}) {
  return (
    <div className="jar-label">
      <h1>{title}</h1>
      {children && <p>{children}</p>}
    </div>
  );
}
