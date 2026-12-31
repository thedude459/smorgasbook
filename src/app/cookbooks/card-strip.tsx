"use client";

import { useEffect, useState } from "react";

/** Models say only roughly where a line is, in percent of the height. */
const ROOM = 3;

/** Shows the part of a card that was hard to read. */
export function CardStrip({
  src,
  top,
  bottom,
}: {
  src: string;
  /** In percent of the picture's height. */
  top: number;
  bottom: number;
}) {
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  useEffect(() => {
    const picture = new Image();
    picture.onload = () =>
      setSize({ w: picture.naturalWidth, h: picture.naturalHeight });
    picture.src = src;
    return () => {
      picture.onload = null;
    };
  }, [src]);
  if (!size) return null;
  const from = Math.max(0, top - ROOM) / 100;
  const to = Math.min(100, bottom + ROOM) / 100;
  // A picture inside a drawing, as our security policy allows no inline style.
  return (
    <svg
      className="strip"
      viewBox={`0 ${from * size.h} ${size.w} ${(to - from) * size.h}`}
      role="img"
      aria-label="This part of the card"
    >
      <image href={src} width={size.w} height={size.h} />
    </svg>
  );
}
