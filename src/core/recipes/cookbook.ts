/** The one person or family that a cookbook belongs to. */
export type CookbookOwner =
  { kind: "person"; personId: string } | { kind: "family"; familyId: string };

/** A collection of recipes with one owner. */
export interface Cookbook {
  id: string;
  name: string;
  owner: CookbookOwner;
}
