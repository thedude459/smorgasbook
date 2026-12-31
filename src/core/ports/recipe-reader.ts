/** What to ask an AI model about pictures of pages. */
interface ReaderRequest {
  /** What it should do, from the app and never from a person or a scan. */
  instructions: string;
  /** The pages in order, each a JPEG. */
  pages: readonly Uint8Array[];
  /** The form of the answer, as a JSON Schema. A service may ignore it. */
  schema: Record<string, unknown>;
  /** An earlier answer that could not be used, and why, or `null`. */
  correction: { reply: string; problem: string } | null;
  /** Ends the request when time is up. */
  signal: AbortSignal;
}

/**
 * An AI model that can look at pictures.
 *
 * It passes on a question and gives back the answer, and knows nothing about
 * recipes. What is asked and whether the answer can be used is decided in
 * `read-recipes.ts`, so that it is the same for every service.
 */
export interface RecipeReader {
  /**
   * @returns the model's answer as it is, which can be anything at all
   * @throws AppError if there is no whole answer. Its message says what to do.
   */
  read(request: ReaderRequest): Promise<string>;
}
