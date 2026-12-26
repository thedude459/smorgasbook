import type { ReactNode } from "react";

/** Larger text for guests, who may not know how to zoom in (SHR-9). */
export default function SharedLayout({ children }: { children: ReactNode }) {
  return <div className="guest wide">{children}</div>;
}
