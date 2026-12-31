"use client";

import { useEffect, useState } from "react";
import type { Doubt } from "../../core/recipes/doubt";

type Place = NonNullable<Doubt["place"]>;

/**
 * Models say only roughly where something is, above all from left to right, so
 * this much more is shown on each side, in percent.
 */
const ROOM = { across: 10, down: 3 };
/** The least to show of the width, so that people see where on the card it is. */
const LEAST_ACROSS = 40;

/** Shows the part of a card that was hard to read, larger. */
export function CardStrip({ src, place }: { src: string; place: Place }) {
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
  const [top, bottom] = widen(place.top, place.bottom, ROOM.down);
  const middle = (place.left + place.right) / 2;
  const [left, right] = widen(
    Math.min(place.left, middle - LEAST_ACROSS / 2 + ROOM.across),
    Math.max(place.right, middle + LEAST_ACROSS / 2 - ROOM.across),
    ROOM.across,
  );
  const box = [
    left * size.w,
    top * size.h,
    (right - left) * size.w,
    (bottom - top) * size.h,
  ];
  // A picture inside a drawing, as our security policy allows no inline style.
  return (
    <svg
      className="strip"
      viewBox={box.join(" ")}
      role="img"
      aria-label="This part of the card"
    >
      <image href={src} width={size.w} height={size.h} />
    </svg>
  );
}

/** Adds room at both ends, up to the edges, and gives them as fractions. */
function widen(start: number, end: number, room: number): [number, number] {
  return [Math.max(0, start - room) / 100, Math.min(100, end + room) / 100];
}
