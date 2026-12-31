import type { Person } from "../accounts/person";
import type { Family, FamilyRole } from "../families/family";
import type { Cookbook, CookbookOwner } from "../recipes/cookbook";
import type { Import } from "../recipes/import";
import type { DishPhoto, Recipe, RecipeContent } from "../recipes/recipe";
import type { Scan } from "../recipes/scan";
import type { ShareLink } from "../sharing/share-link";

/** A new account, with the personal cookbook that comes with it. */
export interface NewAccount {
  person: Person;
  passwordHash: string;
  cookbookId: string;
  cookbookName: string;
}

/** What is needed to check a password when someone signs in. */
interface Credentials {
  personId: string;
  passwordHash: string;
}

/** A one-time link that lets someone join the site, and perhaps a family. */
export interface Invitation {
  /** A hash of the secret in the link. The secret itself is never stored. */
  tokenHash: string;
  /** The family to join, or `null` for the site alone. */
  familyId: string | null;
  createdBy: string;
  expiresAt: Date;
}

/** Something that proves who a person is until it expires. */
export interface PersonToken {
  /** A hash of the secret. The secret itself is never stored. */
  tokenHash: string;
  personId: string;
  expiresAt: Date;
}

/** A device that is signed in. */
export interface StoredSession extends PersonToken {
  /** Moves forward while the session is used, but never past `endsAt`. */
  expiresAt: Date;
  /** When it ends even if it is used every day. */
  endsAt: Date;
}

/** The codes someone types after their password (ACC-10). */
export interface NewSecondStep {
  personId: string;
  /** Shared with their authenticator app, so it cannot be stored as a hash. */
  key: string;
  /** Of the last code that was used. Only later ones are right. */
  lastStep: number;
  backupCodeHashes: string[];
}

/** Someone in a family, and what they may do there. */
export interface FamilyMember {
  person: Person;
  role: FamilyRole;
}

/** A family someone belongs to, and what they may do there. */
export interface FamilyMembership {
  family: Family;
  role: FamilyRole;
}

/** An edit to a recipe. */
export interface RecipeEdit {
  cookbookId: string;
  id: string;
  content: RecipeContent;
  changedBy: string;
  changedAt: Date;
  /** The version the person was looking at when they began editing. */
  version: number;
}

/**
 * Where people, families, cookbooks and recipes are kept.
 *
 * Rules for every adapter, checked by the contract suite in `tests/contract`:
 *
 * - Each method either does all of its work or none of it, also when two
 *   requests arrive together.
 * - Lists come back in no particular order. The app sorts them, because
 *   databases disagree about how letters are ordered.
 * - Something that expires at a given time has expired at that time.
 * - It does not check who is asking. That is the job of the access rule.
 * - When the database cannot be reached, it throws an `AppError` of the kind
 *   `service-unavailable`.
 */
export interface DataStore {
  /**
   * Creates the host's account, which can happen only once for each site.
   *
   * @returns `false` if it was done before, even if that account is now gone.
   */
  createHost(account: NewAccount): Promise<boolean>;

  /**
   * Uses up an invitation to create an account, and joins the family it names.
   * The invitation survives if the email address is taken.
   */
  createAccount(
    account: NewAccount,
    invitationHash: string,
    now: Date,
  ): Promise<"created" | "invalid-invitation" | "email-taken">;

  findPerson(personId: string): Promise<Person | null>;
  listPeople(): Promise<Person[]>;

  /** @param email - in lower case */
  findCredentials(email: string): Promise<Credentials | null>;

  /**
   * Deletes an account with its personal cookbook, sessions, second step,
   * invitations and imports.
   * Recipes the person added to a family's cookbook stay there.
   *
   * @returns `last-owner`, changing nothing, if a family would have no owner.
   */
  removePerson(personId: string): Promise<"removed" | "missing" | "last-owner">;

  addSession(session: StoredSession): Promise<void>;
  /** @returns `null` if the session is unknown or has expired. */
  findSession(
    tokenHash: string,
    now: Date,
  ): Promise<{ person: Person; session: StoredSession } | null>;
  /** Changes when a session expires. Does nothing if it was removed. */
  extendSession(tokenHash: string, expiresAt: Date): Promise<void>;
  removeSession(tokenHash: string): Promise<void>;
  /** Ends all of a person's sessions but one. */
  removeOtherSessions(personId: string, keepTokenHash: string): Promise<void>;

  /** @returns `false`, changing nothing, if the person has one already. */
  addSecondStep(secondStep: NewSecondStep): Promise<boolean>;
  findSecondStep(
    personId: string,
  ): Promise<{ key: string; backupCodesLeft: number } | null>;
  /**
   * Uses up the code of one step, and all before it.
   *
   * @returns `false` if that or a later one was used already.
   */
  useCodeStep(personId: string, step: number): Promise<boolean>;
  /** @returns `false` if the code is unknown or was used already. */
  useBackupCode(personId: string, codeHash: string): Promise<boolean>;
  /** Removes it with its backup codes. Does nothing if there is none. */
  removeSecondStep(personId: string): Promise<void>;

  /** Replaces any earlier reset for the same person. */
  addPasswordReset(reset: PersonToken): Promise<void>;
  /** @returns `null` if the reset is unknown, used or has expired. */
  findPasswordReset(tokenHash: string, now: Date): Promise<PersonToken | null>;
  /**
   * Uses up a reset, sets the new password and ends all the person's sessions.
   *
   * @returns `false` if the reset is unknown, used or has expired.
   */
  resetPassword(
    tokenHash: string,
    passwordHash: string,
    now: Date,
  ): Promise<boolean>;

  addInvitation(invitation: Invitation): Promise<void>;
  /** @returns `null` if the invitation is unknown, used or has expired. */
  findInvitation(tokenHash: string, now: Date): Promise<Invitation | null>;

  /** Creates a family with its cookbook and first owner. */
  createFamily(
    family: Family,
    cookbook: { id: string; name: string },
    ownerId: string,
  ): Promise<void>;
  findFamily(familyId: string): Promise<Family | null>;
  /**
   * Uses up an invitation to add someone who has an account to a family.
   * The invitation survives if they already belong to it.
   */
  joinFamily(
    personId: string,
    invitationHash: string,
    now: Date,
  ): Promise<"joined" | "invalid-invitation" | "already-member">;
  /** @returns `null` if the person is not in the family. */
  findFamilyRole(
    familyId: string,
    personId: string,
  ): Promise<FamilyRole | null>;
  listFamilyMembers(familyId: string): Promise<FamilyMember[]>;
  listFamiliesOf(personId: string): Promise<FamilyMembership[]>;
  /**
   * Someone who stops being an owner loses the invitations they made for it.
   *
   * @returns `last-owner`, changing nothing, if the family would have no owner.
   */
  setFamilyRole(
    familyId: string,
    personId: string,
    role: FamilyRole,
  ): Promise<"changed" | "missing" | "last-owner">;
  /**
   * Ends someone's membership, with the invitations they made for the family
   * and their imports for its cookbook.
   *
   * @returns `last-owner`, changing nothing, if the family would have no owner.
   */
  removeFamilyMember(
    familyId: string,
    personId: string,
  ): Promise<"removed" | "missing" | "last-owner">;

  /**
   * Deletes a family with its cookbook, recipes, memberships and invitations.
   *
   * @returns `false` if there is no such family.
   */
  removeFamily(familyId: string): Promise<boolean>;

  findCookbook(cookbookId: string): Promise<Cookbook | null>;
  findCookbookOf(owner: CookbookOwner): Promise<Cookbook | null>;

  /**
   * Adds all the recipes or, if one of them cannot be added, none. A copy can
   * share the scans and photo of another recipe.
   */
  addRecipes(recipes: Recipe[]): Promise<void>;
  /** @returns `null` if it is not in this cookbook, or was deleted. */
  findRecipe(cookbookId: string, recipeId: string): Promise<Recipe | null>;
  /** Leaves out deleted recipes. */
  listRecipes(cookbookId: string): Promise<Recipe[]>;
  listDeletedRecipes(cookbookId: string): Promise<Recipe[]>;
  /** Counts deleted recipes too, until they are cleared. */
  countRecipes(cookbookId: string): Promise<number>;
  /** @returns `changed`, saving nothing, if someone else saved first. */
  updateRecipe(edit: RecipeEdit): Promise<"saved" | "changed" | "missing">;
  /** @returns `false` if there is no such recipe, or it was deleted before. */
  deleteRecipe(
    cookbookId: string,
    recipeId: string,
    now: Date,
  ): Promise<boolean>;
  /** @returns `false` if there is no such deleted recipe. */
  restoreRecipe(cookbookId: string, recipeId: string): Promise<boolean>;
  /** Removes for good the recipes that were deleted before the given time. */
  clearDeletedRecipes(cookbookId: string, before: Date): Promise<void>;

  /** Writes down a scan's file, before it is stored and has a recipe. */
  addScan(scan: Scan): Promise<void>;
  /** @returns `false` if there is no such recipe, or it was deleted. */
  attachScan(
    cookbookId: string,
    recipeId: string,
    scanId: string,
  ): Promise<boolean>;
  /** @returns `false` if there is no such recipe with this scan. */
  detachScan(
    cookbookId: string,
    recipeId: string,
    scanId: string,
  ): Promise<boolean>;
  /**
   * Gives a recipe a photo of the dish in place of any it had, or none. Its
   * files are written down with `addScan` before.
   *
   * @returns `false` if there is no such recipe, or it was deleted.
   */
  setPhoto(
    cookbookId: string,
    recipeId: string,
    photo: DishPhoto | null,
  ): Promise<boolean>;
  /**
   * Gives up the scans and photos that no import and no recipe has, deleted
   * recipes included. None can get them again.
   *
   * @param addedBefore - spares newer ones, which may be waiting for a recipe
   * @returns the ids of files to delete, also those not yet forgotten from
   * before. A long list comes in parts, one with each call.
   */
  discardUnusedScans(addedBefore: Date): Promise<string[]>;
  /** For when the files of discarded scans are gone. */
  forgetDiscardedScans(ids: string[]): Promise<void>;

  /** Begins an import. Its pages are added with `setImportPage`. */
  addImport(added: Omit<Import, "pages">): Promise<void>;
  /**
   * Gives an import a page, in place of any that was there. Its file is
   * written down with `addScan` before.
   *
   * @param position - counted from 0
   * @returns `false` if there is no such import
   */
  setImportPage(
    importId: string,
    position: number,
    scanId: string,
  ): Promise<boolean>;
  findImport(importId: string): Promise<Import | null>;
  /** Lists all of someone's imports, for any cookbook. */
  listImports(personId: string): Promise<Import[]>;
  /**
   * Changes how far an import is, and can add a recipe that came from it.
   *
   * @param changed - `pages` can only become shorter, at its end
   * @returns `false`, doing neither, if it is gone or was changed since
   * `version`
   */
  changeImport(
    changed: Pick<Import, "id" | "version" | "progress" | "pages">,
    recipe?: Recipe,
  ): Promise<boolean>;
  /** Does nothing if there is no such import. */
  removeImport(importId: string): Promise<void>;

  /**
   * Adds a link, unless there is one to the same recipe or cookbook.
   *
   * It goes when its recipe or cookbook is removed for good.
   *
   * @returns the link there is now, which may be the earlier one.
   */
  addShareLink(link: ShareLink): Promise<ShareLink>;
  /** @returns `null` if there is none, or it was removed. */
  findShareLink(secret: string): Promise<ShareLink | null>;
  /** Lists the links to a cookbook and to recipes in it, also deleted ones. */
  listShareLinks(cookbookId: string): Promise<ShareLink[]>;
  /**
   * Chooses whether guests see scans through a link.
   *
   * @returns `false` if there is no such link.
   */
  setLinkShowsScans(
    cookbookId: string,
    recipeId: string | null,
    showsScans: boolean,
  ): Promise<boolean>;
  /** Does nothing if there is no such link. */
  removeShareLink(cookbookId: string, recipeId: string | null): Promise<void>;

  /**
   * Adds one to a counter, such as failed sign-ins from one address.
   *
   * @param expiresAt - when it starts again from zero. Used only by the call
   * that starts the count; later calls do not extend it.
   * @returns the count, including this one.
   */
  countUp(key: string, now: Date, expiresAt: Date): Promise<number>;
  /** @returns 0 if the counter was never used or has expired. */
  readCount(key: string, now: Date): Promise<number>;
  resetCount(key: string): Promise<void>;

  /** Removes expired sessions, invitations, password resets and counters. */
  clearExpired(now: Date): Promise<void>;

  /** Ends all connections. The store cannot be used afterwards. */
  close(): Promise<void>;
}
