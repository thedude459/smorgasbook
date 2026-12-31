const WORDS = "No One Two Three Four Five Six Seven Eight Nine Ten".split(" ");

/** Writes a number to begin a sentence with, such as "Two". */
export function countInWords(count: number): string {
  return WORDS[count] ?? String(count);
}
