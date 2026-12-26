import { stylePlate } from "./plate-style";

/** The coloured plate of the person a recipe comes from. */
export function Plate({ name }: { name: string }) {
  const { letter, colour } = stylePlate(name);
  return (
    <span
      className={name ? `plate plate-${colour}` : "plate"}
      aria-hidden="true"
    >
      {letter}
    </span>
  );
}
