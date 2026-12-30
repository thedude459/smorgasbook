/** The most that is shown large, about four lines on a phone. */
const LONGEST_OPENING = 200;

/** A story in two parts, each empty if there is nothing to show. */
export interface Story {
  /** The first line, to show large. Empty if it is too long for that. */
  opening: string;
  /** What comes after it. */
  rest: string;
}

/** Splits the story of a recipe, to show how it starts before anything else. */
export function splitStory(story: string): Story {
  const text = story.trim();
  const end = text.search(/\r?\n/);
  const first = end === -1 ? text : text.slice(0, end).trim();
  if (first.length > LONGEST_OPENING) return { opening: "", rest: text };
  return { opening: first, rest: text.slice(first.length).trim() };
}

/** The first line of a story, cut short between words to fit in a list. */
export function shortenStory(story: string): string {
  const { opening, rest } = splitStory(story);
  if (opening || !rest) return opening;
  const start = rest.slice(0, LONGEST_OPENING);
  const lastSpace = start.search(/\s\S*$/);
  return `${(lastSpace > 0 ? start.slice(0, lastSpace) : start).trimEnd()}…`;
}
