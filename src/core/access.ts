import type { Person } from "./accounts/person";
import { AppError } from "./errors";
import type { FamilyRole } from "./families/family";
import type { DataStore } from "./ports/data-store";
import type { Cookbook } from "./recipes/cookbook";
import type { Import } from "./recipes/import";
import type { ShareLink } from "./sharing/share-link";
import { looksLikeSecret } from "./accounts/secrets";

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
 * @param needed - `owner` for what concerns the whole cookbook. In a personal
 * cookbook, its person is the owner.
 * @throws AppError of the kind `not-signed-in`, `not-found`, or `not-allowed`
 * for a member who is not an owner
 */
export async function requireCookbook(
  store: DataStore,
  actor: Person | null,
  cookbookId: string,
  needed: FamilyRole = "member",
): Promise<{ cookbook: Cookbook; role: FamilyRole }> {
  const { id: personId } = requireSignedIn(actor);
  const cookbook = await store.findCookbook(cookbookId);
  if (cookbook) {
    const { owner } = cookbook;
    const role =
      owner.kind === "family"
        ? await store.findFamilyRole(owner.familyId, personId)
        : owner.personId === personId
          ? "owner"
          : null;
    if (role !== null) {
      requireRole(role, needed);
      return { cookbook, role };
    }
  }
  throw new AppError("not-found", "This cookbook is not here.");
}

/**
 * Requires an import that someone began themselves. Nobody else sees it, also
 * in a family (IMP-7), and leaving the family closes it to them too.
 *
 * @throws AppError of the kind `not-signed-in` or `not-found`
 */
export async function requireImport(
  store: DataStore,
  actor: Person | null,
  { cookbookId, id }: { cookbookId: string; id: string },
): Promise<{ person: Person; cookbook: Cookbook; found: Import }> {
  const person = requireSignedIn(actor);
  const { cookbook } = await requireCookbook(store, person, cookbookId);
  const found = await store.findImport(id);
  if (found?.addedBy === person.id && found.cookbookId === cookbookId) {
    return { person, cookbook, found };
  }
  throw new AppError(
    "not-found",
    "These photos are not here. They may have been removed.",
  );
}

/**
 * Requires a share link, for reading only what it covers (SHR-5 to SHR-7).
 * Whoever holds the link may, signed in or not.
 *
 * @param recipeId - the recipe to read, or `null` for what the link opens
 * @throws AppError of the kind `not-found` if the link is unknown, was turned
 * off, or is for something else
 */
export async function requireShareLink(
  store: DataStore,
  secret: string,
  recipeId: string | null = null,
): Promise<ShareLink> {
  const link = looksLikeSecret(secret)
    ? await store.findShareLink(secret)
    : null;
  const isCovered =
    recipeId === null || link?.recipeId === null || link?.recipeId === recipeId;
  if (!link || !isCovered) {
    throw new AppError("not-found", "This link does not work.");
  }
  return link;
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
  requireRole(role, needed);
  return role;
}

function requireRole(role: FamilyRole, needed: FamilyRole): void {
  if (needed === "owner" && role !== "owner") {
    throw new AppError(
      "not-allowed",
      "Only an owner of the family can do this.",
    );
  }
}
