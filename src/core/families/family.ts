/** A group of people who share one cookbook. */
export interface Family {
  id: string;
  name: string;
  createdAt: Date;
}

/** An owner is a member who also invites and removes people. */
export type FamilyRole = "owner" | "member";
