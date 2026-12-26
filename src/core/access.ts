import type { Person } from "./accounts/person";
import { AppError } from "./errors";
import type { FamilyRole } from "./families/family";
import type { DataStore } from "./ports/data-store";
import type { Cookbook } from "./recipes/cookbook";

/**
 * Who may do what. Every page, action and route asks here, on the server.
 *
 * Something a person may not see is reported as not found, because saying "not
 * allowed" would confirm that it exists.
 */

/**
 * Requires someone to be signed in.
 *
 * @throws AppError of the kind `not-signed-in`
 */
export function requireSignedIn(person: Person | null): Person {
  if (!person) {
    throw new AppError("not-signed-in", "Please sign in first.");
  }
  return person;
}

/**
 * Requires the host, who alone manages other people's accounts.
 *
 * @throws AppError of the kind `not-signed-in` or `not-found`
 */
export function requireHost(person: Person | null): Person {
  if (!requireSignedIn(person).isHost) {
    throw new AppError("not-found", "This page does not exist.");
  }
  return person!;
}

/**
 * Requires someone who may read and change the recipes in a cookbook: its
 * person, or any member of its family (SHR-1, SHR-2).
 *
 * @throws AppError of the kind `not-signed-in` or `not-found`
 */
export async function requireCookbook(
  store: DataStore,
  actor: Person | null,
  cookbookId: string,
): Promise<Cookbook> {
  const { id: personId } = requireSignedIn(actor);
  const cookbook = await store.findCookbook(cookbookId);
  if (cookbook) {
    const { owner } = cookbook;
    const isAllowed =
      owner.kind === "person"
        ? owner.personId === personId
        : (await store.findFamilyRole(owner.familyId, personId)) !== null;
    if (isAllowed) return cookbook;
  }
  throw new AppError("not-found", "This cookbook is not here.");
}

/**
 * Requires someone in a family.
 *
 * @param needed - `owner` for what only owners may do
 * @returns what they are in the family
 * @throws AppError of the kind `not-signed-in`, `not-found` for someone who is
 * not in it, or `not-allowed` for a member who is not an owner
 */
export async function requireFamily(
  store: DataStore,
  actor: Person | null,
  familyId: string,
  needed: FamilyRole = "member",
): Promise<FamilyRole> {
  const { id: personId } = requireSignedIn(actor);
  const role = await store.findFamilyRole(familyId, personId);
  if (role === null) {
    throw new AppError("not-found", "This family is not here.");
  }
  if (needed === "owner" && role !== "owner") {
    throw new AppError(
      "not-allowed",
      "Only an owner of the family can do this.",
    );
  }
  return role;
}
