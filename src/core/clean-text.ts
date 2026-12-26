/**
 * Removes what a reader cannot see but a recipe could hide or be harmed by
 * (BOOK-15): control characters, marks that turn text around, and characters
 * that take no space. New lines stay, and a tab becomes a space.
 *
 * Accents, other alphabets and emoji stay, with the invisible joiners that
 * some languages and emoji need. The flags of England, Scotland and Wales are
 * spelled with characters that are removed anywhere else.
 */
export function cleanText(value: string): string {
  return value
    .toWellFormed()
    .replace(/\r\n?|[\u0085\u2028\u2029]/g, "\n")
    .replaceAll("\t", " ")
    .replace(
      /(\u{1F3F4}[\u{E0020}-\u{E007E}]{1,8}\u{E007F})|[^\P{Cc}\n]|[\u00AD\u200B\u202A-\u202E\u2060-\u206F\uFEFF\u{E0000}-\u{E007F}]/gu,
      "$1",
    );
}
