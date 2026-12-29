/** Lets anyone who has it read one recipe, or a whole cookbook (SHR-5, 6). */
export interface ShareLink {
  /** Kept as it is, unlike other secrets, so that the link can be sent again. */
  secret: string;
  cookbookId: string;
  /** The one recipe it opens, or `null` for the whole cookbook. */
  recipeId: string | null;
  /** Whether guests see scans. Off by default (SHR-8). */
  showsScans: boolean;
  /** A person's id. That person may since have deleted their account. */
  createdBy: string;
  createdAt: Date;
}
