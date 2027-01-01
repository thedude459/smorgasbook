/** What a form shows after it was sent. */
export interface FormState {
  /** What went wrong, and what to do next. */
  error?: string;
  /** What is wrong with each field, by its name. */
  fields?: Record<string, string>;
  /**
   * What someone typed, to put back when no script could keep it. Never holds
   * a password.
   */
  typed?: Record<string, string>;
  /** The password is right, but a code is needed too (ACC-10). */
  needsCode?: boolean;
  /** What was done. */
  done?: string;
  /** Scans and photos to send next, after restoring their recipes. */
  scans?: { recipeId: string; path: string; isPhoto: boolean }[];
  /** Of the import that was begun, to send its photos next. */
  importId?: string;
  /** A one-time link to pass on. It cannot be shown again. */
  link?: string;
}
