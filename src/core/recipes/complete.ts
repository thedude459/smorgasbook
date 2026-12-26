/** A way to finish what is being typed. */
export interface Completion {
  /** The whole word or words, for showing. */
  word: string;
  /** What is still missing, to put after what was typed. */
  rest: string;
}

/**
 * Finds words that begin with what is being typed.
 *
 * @param typed - the text before the cursor
 * @returns at most four. The last three words are tried together first, so
 * that "brown su" offers "brown sugar".
 */
export function complete(typed: string, words: string[]): Completion[] {
  const last = /(?:[\p{L}\p{M}'’-]+ ){0,2}[\p{L}\p{M}'’-]+$/u.exec(typed)?.[0];
  if (!last) return [];
  const parts = last.toLowerCase().split(" ");
  for (let from = 0; from < parts.length; from++) {
    const start = parts.slice(from).join(" ");
    if (start.length < 2) return [];
    const found = words.filter(
      (word) =>
        word.length > start.length && word.toLowerCase().startsWith(start),
    );
    if (found.length > 0) {
      return found
        .slice(0, 4)
        .map((word) => ({ word, rest: word.slice(start.length) }));
    }
  }
  return [];
}
