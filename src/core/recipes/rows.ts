/**
 * Ingredients and steps are kept as lines, in the family's own words. A line
 * that starts with "# " is a heading, such as "# For the sauce" (BOOK-12). So
 * recipes from before there were headings need no change, and a plain text box
 * can show and take them too.
 */
const HEADING = /^#\s+(?=\S)/;

/** One line of the ingredients or steps, as it is shown. */
export interface Row {
  text: string;
  isHeading: boolean;
}

/** Reads a line as it is stored. */
export function readRow(line: string): Row {
  return { text: line.replace(HEADING, ""), isHeading: HEADING.test(line) };
}

/** Writes a line as it is stored. A heading without words is empty. */
export function writeRow({ text, isHeading }: Row): string {
  return isHeading && text.trim() !== "" ? `# ${text.trim()}` : text.trim();
}

/** Lines that belong together. */
export interface Section {
  /** Empty for lines that come before any heading. */
  heading: string;
  lines: string[];
  /** The number of the first line, counting on from the section before. */
  start: number;
}

/** Puts lines under their headings. */
export function groupRows(lines: string[]): Section[] {
  const sections: Section[] = [];
  let count = 0;
  for (const { text, isHeading } of lines.map(readRow)) {
    if (isHeading || sections.length === 0) {
      const heading = isHeading ? text : "";
      sections.push({ heading, lines: [], start: count + 1 });
    }
    if (isHeading) continue;
    sections.at(-1)!.lines.push(text);
    count++;
  }
  return sections;
}
