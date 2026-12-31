"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

const FIRST_MS = 2_000;
const SLOWEST_MS = 15_000;

/** Looks whether the reading is done, less often the longer it takes. */
export function LookAgain() {
  const router = useRouter();
  useEffect(() => {
    let wait = FIRST_MS;
    let timer = setTimeout(look, wait);
    function look() {
      // Nobody is watching while the page is in the background.
      if (!document.hidden) router.refresh();
      wait = Math.min(SLOWEST_MS, wait * 1.3);
      timer = setTimeout(look, wait);
    }
    return () => clearTimeout(timer);
  }, [router]);
  return (
    <noscript>
      <p>Reload this page in a minute.</p>
    </noscript>
  );
}
