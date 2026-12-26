/** What a form shows after it was sent. */
export interface FormState {
  /** What went wrong, and what to do next. */
  error?: string;
  /** What was done. */
  done?: string;
  /** A one-time link to pass on. It cannot be shown again. */
  link?: string;
}
