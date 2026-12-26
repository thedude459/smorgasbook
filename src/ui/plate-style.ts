/** How many colours of plate there are in `globals.css`. */
export const PLATE_COLOURS = 8;

/**
 * Picks the plate of the person a recipe comes from. The same name always gets
 * the same colour, on every page and in every cookbook. Two people can have the
 * same one, so the name always stands beside it.
 *
 * @param name - as written on the recipe, and empty when nobody is named
 * @returns the letter on the plate, and a colour from 1 to {@link PLATE_COLOURS}
 */
export function stylePlate(name: string): { letter: string; colour: number } {
  const plain = name.normalize("NFC").trim().toLowerCase();
  const letter = /[\p{L}\p{N}]/u.exec(plain)?.[0].toUpperCase() ?? "";
  let sum = 0;
  for (const character of plain) {
    sum = (sum * 31 + character.codePointAt(0)!) % 65_521;
  }
  return { letter, colour: (sum % PLATE_COLOURS) + 1 };
}
