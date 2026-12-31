import { sql, type Kysely, type Selectable, type Transaction } from "kysely";
import type { Person } from "../../../core/accounts/person";
import type { Family, FamilyRole } from "../../../core/families/family";
import type {
  DataStore,
  FamilyMember,
  FamilyMembership,
  Invitation,
  NewAccount,
  NewSecondStep,
  PersonToken,
  RecipeEdit,
  StoredSession,
} from "../../../core/ports/data-store";
import type { Cookbook, CookbookOwner } from "../../../core/recipes/cookbook";
import {
  importProgressSchema,
  type Import,
} from "../../../core/recipes/import";
import {
  recipeContentSchema,
  type DishPhoto,
  type Recipe,
} from "../../../core/recipes/recipe";
import type { Scan, ScanType } from "../../../core/recipes/scan";
import type { ShareLink } from "../../../core/sharing/share-link";
import type { Database } from "./schema";

/** SQLite allows about 32,000 values in one statement; a recipe uses 10. */
const RECIPES_PER_INSERT = 500;

/** How many files to give up at a time, so that a request stays short. */
const SCANS_PER_CLEANING = 100;

/** Undoes a transaction, and carries the answer to give the caller. */
class Undo<T> extends Error {
  constructor(readonly outcome: T) {
    super("The transaction was undone on purpose.");
  }
}

/** The data store for every database that speaks SQL. */
export class SqlDataStore implements DataStore {
  constructor(private readonly db: Kysely<Database>) {}

  createHost(account: NewAccount): Promise<boolean> {
    return this.transaction(async (tx) => {
      const claimed = await tx
        .insertInto("site_setup")
        .values({ id: "host", done_at: toText(account.person.createdAt) })
        .onConflict((c) => c.column("id").doNothing())
        .returning("id")
        .executeTakeFirst();
      if (!claimed) return false;
      // The first account of all, so its email address cannot be taken.
      await insertAccount(tx, account);
      return true;
    });
  }

  createAccount(account: NewAccount, invitationHash: string, now: Date) {
    type Outcome = "created" | "invalid-invitation" | "email-taken";
    return this.transaction<Outcome>(async (tx) => {
      const invitation = await takeInvitation(tx, invitationHash, now);
      if (!invitation) return "invalid-invitation";
      if (!(await insertAccount(tx, account))) {
        throw new Undo<Outcome>("email-taken");
      }
      if (invitation.family_id !== null) {
        await tx
          .insertInto("family_members")
          .values({
            family_id: invitation.family_id,
            person_id: account.person.id,
            role: "member",
          })
          .execute();
      }
      return "created";
    });
  }

  async findPerson(personId: string): Promise<Person | null> {
    const row = await this.db
      .selectFrom("people")
      .selectAll()
      .where("id", "=", personId)
      .executeTakeFirst();
    return row ? toPerson(row) : null;
  }

  async listPeople(): Promise<Person[]> {
    const rows = await this.db.selectFrom("people").selectAll().execute();
    return rows.map(toPerson);
  }

  async findCredentials(email: string) {
    const row = await this.db
      .selectFrom("people")
      .select(["id", "password_hash"])
      .where("email", "=", email)
      .executeTakeFirst();
    return row ? { personId: row.id, passwordHash: row.password_hash } : null;
  }

  removePerson(personId: string) {
    type Outcome = "removed" | "missing" | "last-owner";
    return this.transaction<Outcome>(async (tx) => {
      const memberships = await tx
        .selectFrom("family_members")
        .select("family_id")
        .where("person_id", "=", personId)
        // Always locked in the same order, so two removals cannot deadlock.
        .orderBy("family_id")
        .execute();
      for (const { family_id: familyId } of memberships) {
        await lockFamily(tx, familyId);
        if (await isLastOwner(tx, familyId, personId)) return "last-owner";
      }
      const removed = await tx
        .deleteFrom("people")
        .where("id", "=", personId)
        .returning("id")
        .executeTakeFirst();
      return removed ? "removed" : "missing";
    });
  }

  async addSession(session: StoredSession): Promise<void> {
    await this.db
      .insertInto("sessions")
      .values({ ...fromToken(session), ends_at: toText(session.endsAt) })
      .execute();
  }

  async findSession(tokenHash: string, now: Date) {
    const row = await this.db
      .selectFrom("sessions")
      .innerJoin("people", "people.id", "sessions.person_id")
      .selectAll("people")
      .select(["sessions.expires_at", "sessions.ends_at"])
      .where("sessions.token_hash", "=", tokenHash)
      .where("sessions.expires_at", ">", toText(now))
      .executeTakeFirst();
    if (!row) return null;
    const person = toPerson(row);
    const session = {
      tokenHash,
      personId: person.id,
      expiresAt: new Date(row.expires_at),
      endsAt: new Date(row.ends_at),
    };
    return { person, session };
  }

  async extendSession(tokenHash: string, expiresAt: Date): Promise<void> {
    await this.db
      .updateTable("sessions")
      .set({ expires_at: toText(expiresAt) })
      .where("token_hash", "=", tokenHash)
      .execute();
  }

  async removeSession(tokenHash: string): Promise<void> {
    await this.db
      .deleteFrom("sessions")
      .where("token_hash", "=", tokenHash)
      .execute();
  }

  async removeOtherSessions(
    personId: string,
    keepTokenHash: string,
  ): Promise<void> {
    await this.db
      .deleteFrom("sessions")
      .where("person_id", "=", personId)
      .where("token_hash", "!=", keepTokenHash)
      .execute();
  }

  addSecondStep(secondStep: NewSecondStep): Promise<boolean> {
    const { personId, key, lastStep, backupCodeHashes } = secondStep;
    return this.transaction(async (tx) => {
      const added = await tx
        .insertInto("second_steps")
        .values({ person_id: personId, key, last_step: lastStep })
        .onConflict((c) => c.column("person_id").doNothing())
        .returning("person_id")
        .executeTakeFirst();
      if (!added) return false;
      const codes = backupCodeHashes.map((code_hash) => ({
        person_id: personId,
        code_hash,
      }));
      await tx.insertInto("backup_codes").values(codes).execute();
      return true;
    });
  }

  async findSecondStep(personId: string) {
    const row = await this.db
      .selectFrom("second_steps")
      .select((eb) => [
        "key",
        eb
          .selectFrom("backup_codes")
          .whereRef("backup_codes.person_id", "=", "second_steps.person_id")
          .select((codes) => codes.fn.countAll().as("count"))
          .as("left"),
      ])
      .where("person_id", "=", personId)
      .executeTakeFirst();
    // Postgres gives counts as text.
    return row ? { key: row.key, backupCodesLeft: Number(row.left) } : null;
  }

  async useCodeStep(personId: string, step: number): Promise<boolean> {
    const row = await this.db
      .updateTable("second_steps")
      .set({ last_step: step })
      .where("person_id", "=", personId)
      .where("last_step", "<", step)
      .returning("person_id")
      .executeTakeFirst();
    return row !== undefined;
  }

  async useBackupCode(personId: string, codeHash: string): Promise<boolean> {
    const row = await this.db
      .deleteFrom("backup_codes")
      .where("person_id", "=", personId)
      .where("code_hash", "=", codeHash)
      .returning("person_id")
      .executeTakeFirst();
    return row !== undefined;
  }

  async removeSecondStep(personId: string): Promise<void> {
    await this.db
      .deleteFrom("second_steps")
      .where("person_id", "=", personId)
      .execute();
  }

  async addPasswordReset(reset: PersonToken): Promise<void> {
    const row = fromToken(reset);
    await this.db
      .insertInto("password_resets")
      .values(row)
      .onConflict((c) =>
        c.column("person_id").doUpdateSet({
          token_hash: row.token_hash,
          expires_at: row.expires_at,
        }),
      )
      .execute();
  }

  async findPasswordReset(tokenHash: string, now: Date) {
    const row = await this.db
      .selectFrom("password_resets")
      .selectAll()
      .where("token_hash", "=", tokenHash)
      .where("expires_at", ">", toText(now))
      .executeTakeFirst();
    if (!row) return null;
    return {
      tokenHash: row.token_hash,
      personId: row.person_id,
      expiresAt: new Date(row.expires_at),
    };
  }

  resetPassword(tokenHash: string, passwordHash: string, now: Date) {
    return this.transaction(async (tx) => {
      const reset = await tx
        .deleteFrom("password_resets")
        .where("token_hash", "=", tokenHash)
        .where("expires_at", ">", toText(now))
        .returning("person_id")
        .executeTakeFirst();
      if (!reset) return false;
      await tx
        .updateTable("people")
        .set({ password_hash: passwordHash })
        .where("id", "=", reset.person_id)
        .execute();
      await tx
        .deleteFrom("sessions")
        .where("person_id", "=", reset.person_id)
        .execute();
      return true;
    });
  }

  async addInvitation(invitation: Invitation): Promise<void> {
    await this.db
      .insertInto("invitations")
      .values({
        token_hash: invitation.tokenHash,
        family_id: invitation.familyId,
        created_by: invitation.createdBy,
        expires_at: toText(invitation.expiresAt),
      })
      .execute();
  }

  async findInvitation(tokenHash: string, now: Date) {
    const row = await this.db
      .selectFrom("invitations")
      .selectAll()
      .where("token_hash", "=", tokenHash)
      .where("expires_at", ">", toText(now))
      .executeTakeFirst();
    if (!row) return null;
    return {
      tokenHash: row.token_hash,
      familyId: row.family_id,
      createdBy: row.created_by,
      expiresAt: new Date(row.expires_at),
    };
  }

  createFamily(
    family: Family,
    cookbook: { id: string; name: string },
    ownerId: string,
  ): Promise<void> {
    return this.transaction(async (tx) => {
      await tx.insertInto("families").values(fromFamily(family)).execute();
      await tx
        .insertInto("cookbooks")
        .values({ ...cookbook, person_id: null, family_id: family.id })
        .execute();
      await tx
        .insertInto("family_members")
        .values({ family_id: family.id, person_id: ownerId, role: "owner" })
        .execute();
    });
  }

  async findFamily(familyId: string): Promise<Family | null> {
    const row = await this.db
      .selectFrom("families")
      .selectAll()
      .where("id", "=", familyId)
      .executeTakeFirst();
    return row ? toFamily(row) : null;
  }

  joinFamily(personId: string, invitationHash: string, now: Date) {
    type Outcome = "joined" | "invalid-invitation" | "already-member";
    return this.transaction<Outcome>(async (tx) => {
      const invitation = await takeInvitation(tx, invitationHash, now);
      if (!invitation) return "invalid-invitation";
      if (invitation.family_id === null) {
        throw new Undo<Outcome>("invalid-invitation");
      }
      const joined = await tx
        .insertInto("family_members")
        .values({
          family_id: invitation.family_id,
          person_id: personId,
          role: "member",
        })
        .onConflict((c) => c.columns(["family_id", "person_id"]).doNothing())
        .returning("person_id")
        .executeTakeFirst();
      if (!joined) throw new Undo<Outcome>("already-member");
      return "joined";
    });
  }

  findFamilyRole(familyId: string, personId: string) {
    return findRole(this.db, familyId, personId);
  }

  async listFamilyMembers(familyId: string): Promise<FamilyMember[]> {
    const rows = await this.db
      .selectFrom("family_members")
      .innerJoin("people", "people.id", "family_members.person_id")
      .selectAll("people")
      .select("family_members.role")
      .where("family_members.family_id", "=", familyId)
      .execute();
    return rows.map((row) => ({
      person: toPerson(row),
      role: toRole(row.role),
    }));
  }

  async listFamiliesOf(personId: string): Promise<FamilyMembership[]> {
    const rows = await this.db
      .selectFrom("family_members")
      .innerJoin("families", "families.id", "family_members.family_id")
      .selectAll("families")
      .select("family_members.role")
      .where("family_members.person_id", "=", personId)
      .execute();
    return rows.map((row) => ({
      family: toFamily(row),
      role: toRole(row.role),
    }));
  }

  setFamilyRole(familyId: string, personId: string, role: FamilyRole) {
    type Outcome = "changed" | "missing" | "last-owner";
    return this.transaction<Outcome>(async (tx) => {
      await lockFamily(tx, familyId);
      if ((await findRole(tx, familyId, personId)) === null) return "missing";
      if (role !== "owner") {
        if (await isLastOwner(tx, familyId, personId)) return "last-owner";
        await removeInvitations(tx, familyId, personId);
      }
      await tx
        .updateTable("family_members")
        .set({ role })
        .where("family_id", "=", familyId)
        .where("person_id", "=", personId)
        .execute();
      return "changed";
    });
  }

  removeFamilyMember(familyId: string, personId: string) {
    type Outcome = "removed" | "missing" | "last-owner";
    return this.transaction<Outcome>(async (tx) => {
      await lockFamily(tx, familyId);
      if ((await findRole(tx, familyId, personId)) === null) return "missing";
      if (await isLastOwner(tx, familyId, personId)) return "last-owner";
      await removeInvitations(tx, familyId, personId);
      await tx
        .deleteFrom("family_members")
        .where("family_id", "=", familyId)
        .where("person_id", "=", personId)
        .execute();
      await tx
        .deleteFrom("imports")
        .where("added_by", "=", personId)
        .where("cookbook_id", "in", (eb) =>
          eb
            .selectFrom("cookbooks")
            .select("id")
            .where("family_id", "=", familyId),
        )
        .execute();
      return "removed";
    });
  }

  async removeFamily(familyId: string): Promise<boolean> {
    // The tables remove everything that belongs to it.
    const removed = await this.db
      .deleteFrom("families")
      .where("id", "=", familyId)
      .returning("id")
      .executeTakeFirst();
    return removed !== undefined;
  }

  async findCookbook(cookbookId: string): Promise<Cookbook | null> {
    const row = await this.db
      .selectFrom("cookbooks")
      .selectAll()
      .where("id", "=", cookbookId)
      .executeTakeFirst();
    return row ? toCookbook(row) : null;
  }

  async findCookbookOf(owner: CookbookOwner): Promise<Cookbook | null> {
    const cookbooks = this.db.selectFrom("cookbooks").selectAll();
    const row = await (
      owner.kind === "person"
        ? cookbooks.where("person_id", "=", owner.personId)
        : cookbooks.where("family_id", "=", owner.familyId)
    ).executeTakeFirst();
    return row ? toCookbook(row) : null;
  }

  addRecipes(recipes: Recipe[]): Promise<void> {
    return this.transaction((tx) => insertRecipes(tx, recipes));
  }

  async findRecipe(cookbookId: string, recipeId: string) {
    const row = await this.db
      .selectFrom("recipes")
      .selectAll()
      .where("cookbook_id", "=", cookbookId)
      .where("id", "=", recipeId)
      .where("deleted_at", "is", null)
      .executeTakeFirst();
    return row ? (await this.toRecipes([row]))[0]! : null;
  }

  async listRecipes(cookbookId: string): Promise<Recipe[]> {
    const rows = await this.db
      .selectFrom("recipes")
      .selectAll()
      .where("cookbook_id", "=", cookbookId)
      .where("deleted_at", "is", null)
      .execute();
    return this.toRecipes(rows);
  }

  async listDeletedRecipes(cookbookId: string): Promise<Recipe[]> {
    const rows = await this.db
      .selectFrom("recipes")
      .selectAll()
      .where("cookbook_id", "=", cookbookId)
      .where("deleted_at", "is not", null)
      .execute();
    return this.toRecipes(rows);
  }

  async countRecipes(cookbookId: string): Promise<number> {
    const { count } = await this.db
      .selectFrom("recipes")
      .select(({ fn }) => fn.countAll().as("count"))
      .where("cookbook_id", "=", cookbookId)
      .executeTakeFirstOrThrow();
    // Postgres sends it as text.
    return Number(count);
  }

  async updateRecipe(edit: RecipeEdit) {
    const saved = await this.db
      .updateTable("recipes")
      .set({
        content: JSON.stringify(edit.content),
        changed_by: edit.changedBy,
        changed_at: toText(edit.changedAt),
        version: edit.version + 1,
      })
      .where("cookbook_id", "=", edit.cookbookId)
      .where("id", "=", edit.id)
      .where("version", "=", edit.version)
      .where("deleted_at", "is", null)
      .returning("id")
      .executeTakeFirst();
    if (saved) return "saved";
    const exists = await this.findRecipe(edit.cookbookId, edit.id);
    return exists ? "changed" : "missing";
  }

  async deleteRecipe(cookbookId: string, recipeId: string, now: Date) {
    const deleted = await this.db
      .updateTable("recipes")
      .set({ deleted_at: toText(now) })
      .where("cookbook_id", "=", cookbookId)
      .where("id", "=", recipeId)
      .where("deleted_at", "is", null)
      .returning("id")
      .executeTakeFirst();
    return deleted !== undefined;
  }

  async restoreRecipe(cookbookId: string, recipeId: string) {
    const restored = await this.db
      .updateTable("recipes")
      .set({ deleted_at: null })
      .where("cookbook_id", "=", cookbookId)
      .where("id", "=", recipeId)
      .where("deleted_at", "is not", null)
      .returning("id")
      .executeTakeFirst();
    return restored !== undefined;
  }

  async clearDeletedRecipes(cookbookId: string, before: Date): Promise<void> {
    await this.db
      .deleteFrom("recipes")
      .where("cookbook_id", "=", cookbookId)
      .where("deleted_at", "<", toText(before))
      .execute();
  }

  async addScan({ id, type, addedAt, hash }: Scan): Promise<void> {
    await this.db
      .insertInto("scans")
      .values({ id, type, added_at: toText(addedAt), hash })
      .execute();
  }

  async attachScan(cookbookId: string, recipeId: string, scanId: string) {
    const attached = await this.db
      .insertInto("recipe_scans")
      .columns(["recipe_id", "scan_id"])
      .expression((eb) =>
        eb
          .selectFrom("recipes")
          .select(["id", eb.val(scanId).as("scan_id")])
          .where("cookbook_id", "=", cookbookId)
          .where("id", "=", recipeId)
          .where("deleted_at", "is", null),
      )
      .returning("scan_id")
      .executeTakeFirst();
    return attached !== undefined;
  }

  async detachScan(cookbookId: string, recipeId: string, scanId: string) {
    const detached = await this.db
      .deleteFrom("recipe_scans")
      .where("scan_id", "=", scanId)
      .where("recipe_id", "in", (eb) =>
        eb
          .selectFrom("recipes")
          .select("id")
          .where("cookbook_id", "=", cookbookId)
          .where("id", "=", recipeId)
          .where("deleted_at", "is", null),
      )
      .returning("scan_id")
      .executeTakeFirst();
    return detached !== undefined;
  }

  async setPhoto(
    cookbookId: string,
    recipeId: string,
    photo: DishPhoto | null,
  ) {
    const { numUpdatedRows } = await this.db
      .updateTable("recipes")
      .set({
        photo_id: photo?.id ?? null,
        photo_small_id: photo?.smallId ?? null,
      })
      .where("cookbook_id", "=", cookbookId)
      .where("id", "=", recipeId)
      .where("deleted_at", "is", null)
      .executeTakeFirstOrThrow();
    return numUpdatedRows > 0n;
  }

  discardUnusedScans(addedBefore: Date): Promise<string[]> {
    return this.transaction(async (tx) => {
      const unused = await tx
        .selectFrom("scans")
        .select("id")
        .where("added_at", "<", toText(addedBefore))
        .where(({ not, exists, selectFrom }) =>
          not(
            exists(
              selectFrom("recipe_scans")
                .select("scan_id")
                .whereRef("scan_id", "=", "scans.id"),
            ),
          ),
        )
        .where(({ not, exists, selectFrom }) =>
          not(
            exists(
              selectFrom("import_scans")
                .select("scan_id")
                .whereRef("scan_id", "=", "scans.id"),
            ),
          ),
        )
        // Apart, because a database finds each of these by its own index.
        .where(({ not, exists, selectFrom }) =>
          not(
            exists(
              selectFrom("recipes")
                .select("photo_id")
                .whereRef("photo_id", "=", "scans.id"),
            ),
          ),
        )
        .where(({ not, exists, selectFrom }) =>
          not(
            exists(
              selectFrom("recipes")
                .select("photo_small_id")
                .whereRef("photo_small_id", "=", "scans.id"),
            ),
          ),
        )
        .limit(SCANS_PER_CLEANING)
        .execute();
      if (unused.length > 0) {
        const ids = unused.map(({ id }) => id);
        // Fails, and undoes all of this, if a recipe or import got one just now.
        await tx.deleteFrom("scans").where("id", "in", ids).execute();
        await tx
          .insertInto("discarded_scans")
          .values(unused)
          .onConflict((c) => c.column("id").doNothing())
          .execute();
      }
      const discarded = await tx
        .selectFrom("discarded_scans")
        .select("id")
        .limit(SCANS_PER_CLEANING)
        .execute();
      return discarded.map(({ id }) => id);
    });
  }

  async forgetDiscardedScans(ids: string[]): Promise<void> {
    if (ids.length === 0) return;
    await this.db
      .deleteFrom("discarded_scans")
      .where("id", "in", ids)
      .execute();
  }

  async addImport(added: Omit<Import, "pages">): Promise<void> {
    await this.db
      .insertInto("imports")
      .values({
        id: added.id,
        cookbook_id: added.cookbookId,
        added_by: added.addedBy,
        added_at: toText(added.addedAt),
        progress: JSON.stringify(added.progress),
        version: added.version,
      })
      .execute();
  }

  async setImportPage(importId: string, position: number, scanId: string) {
    const set = await this.db
      .insertInto("import_scans")
      .columns(["import_id", "position", "scan_id"])
      .expression((eb) =>
        eb
          .selectFrom("imports")
          .select([
            "id",
            sql<number>`cast(${position} as integer)`.as("position"),
            eb.val(scanId).as("scan_id"),
          ])
          .where("id", "=", importId),
      )
      .onConflict((c) =>
        c
          .columns(["import_id", "position"])
          .doUpdateSet((eb) => ({ scan_id: eb.ref("excluded.scan_id") })),
      )
      .returning("scan_id")
      .executeTakeFirst();
    return set !== undefined;
  }

  async findImport(importId: string): Promise<Import | null> {
    const rows = await this.db
      .selectFrom("imports")
      .selectAll()
      .where("id", "=", importId)
      .execute();
    return (await this.toImports(rows))[0] ?? null;
  }

  async listImports(personId: string): Promise<Import[]> {
    const rows = await this.db
      .selectFrom("imports")
      .selectAll()
      .where("added_by", "=", personId)
      .execute();
    return this.toImports(rows);
  }

  changeImport(
    changed: Pick<Import, "id" | "version" | "progress" | "pages">,
    recipe?: Recipe,
  ): Promise<boolean> {
    return this.transaction(async (tx) => {
      const { numUpdatedRows } = await tx
        .updateTable("imports")
        .set({
          progress: JSON.stringify(changed.progress),
          version: changed.version + 1,
        })
        .where("id", "=", changed.id)
        .where("version", "=", changed.version)
        .executeTakeFirstOrThrow();
      if (numUpdatedRows === 0n) return false;
      await tx
        .deleteFrom("import_scans")
        .where("import_id", "=", changed.id)
        .where("position", ">=", changed.pages.length)
        .execute();
      if (recipe) await insertRecipes(tx, [recipe]);
      return true;
    });
  }

  async removeImport(importId: string): Promise<void> {
    await this.db.deleteFrom("imports").where("id", "=", importId).execute();
  }

  async addShareLink(link: ShareLink): Promise<ShareLink> {
    const opensId = link.recipeId ?? link.cookbookId;
    return this.transaction(async (tx) => {
      await tx
        .insertInto("share_links")
        .values({
          opens_id: opensId,
          secret: link.secret,
          cookbook_id: link.cookbookId,
          recipe_id: link.recipeId,
          shows_scans: link.showsScans ? 1 : 0,
          created_by: link.createdBy,
          created_at: toText(link.createdAt),
        })
        .onConflict((conflict) => conflict.column("opens_id").doNothing())
        .execute();
      const row = await tx
        .selectFrom("share_links")
        .selectAll()
        .where("opens_id", "=", opensId)
        .executeTakeFirstOrThrow();
      return toShareLink(row);
    });
  }

  async findShareLink(secret: string): Promise<ShareLink | null> {
    const row = await this.db
      .selectFrom("share_links")
      .selectAll()
      .where("secret", "=", secret)
      .executeTakeFirst();
    return row ? toShareLink(row) : null;
  }

  async listShareLinks(cookbookId: string): Promise<ShareLink[]> {
    const rows = await this.db
      .selectFrom("share_links")
      .selectAll()
      .where("cookbook_id", "=", cookbookId)
      .execute();
    return rows.map(toShareLink);
  }

  async setLinkShowsScans(
    cookbookId: string,
    recipeId: string | null,
    showsScans: boolean,
  ): Promise<boolean> {
    const changed = await this.db
      .updateTable("share_links")
      .set({ shows_scans: showsScans ? 1 : 0 })
      .where("cookbook_id", "=", cookbookId)
      .where("recipe_id", recipeId === null ? "is" : "=", recipeId)
      .returning("secret")
      .executeTakeFirst();
    return changed !== undefined;
  }

  async removeShareLink(
    cookbookId: string,
    recipeId: string | null,
  ): Promise<void> {
    await this.db
      .deleteFrom("share_links")
      .where("cookbook_id", "=", cookbookId)
      // Not by "opens_id", where the id of the cookbook would do for a recipe's.
      .where("recipe_id", recipeId === null ? "is" : "=", recipeId)
      .execute();
  }

  async countUp(key: string, now: Date, expiresAt: Date): Promise<number> {
    const row = await this.db
      .insertInto("counters")
      .values({ key, count: 1, expires_at: toText(expiresAt) })
      .onConflict((c) =>
        c.column("key").doUpdateSet((eb) => {
          const expired = eb("counters.expires_at", "<=", toText(now));
          return {
            count: eb
              .case()
              .when(expired)
              .then(1)
              .else(eb("counters.count", "+", 1))
              .end(),
            expires_at: eb
              .case()
              .when(expired)
              .then(toText(expiresAt))
              .else(eb.ref("counters.expires_at"))
              .end(),
          };
        }),
      )
      .returning("count")
      .executeTakeFirstOrThrow();
    return row.count;
  }

  async readCount(key: string, now: Date): Promise<number> {
    const row = await this.db
      .selectFrom("counters")
      .select("count")
      .where("key", "=", key)
      .where("expires_at", ">", toText(now))
      .executeTakeFirst();
    return row?.count ?? 0;
  }

  async resetCount(key: string): Promise<void> {
    await this.db.deleteFrom("counters").where("key", "=", key).execute();
  }

  async clearExpired(now: Date): Promise<void> {
    const tables = [
      "sessions",
      "invitations",
      "password_resets",
      "counters",
    ] as const;
    for (const table of tables) {
      await this.db
        .deleteFrom(table)
        .where("expires_at", "<=", toText(now))
        .execute();
    }
  }

  close(): Promise<void> {
    return this.db.destroy();
  }

  /** Adds their scans to recipes, which are all from the same cookbook. */
  private async toRecipes(
    rows: Selectable<Database["recipes"]>[],
  ): Promise<Recipe[]> {
    const [first] = rows;
    if (!first) return [];
    const found = await this.db
      .selectFrom("recipe_scans")
      .innerJoin("scans", "scans.id", "recipe_scans.scan_id")
      .innerJoin("recipes", "recipes.id", "recipe_scans.recipe_id")
      .select([
        "recipe_id",
        "scans.id",
        "scans.type",
        "scans.added_at",
        "scans.hash",
      ])
      .where("recipes.cookbook_id", "=", first.cookbook_id)
      .$if(rows.length === 1, (q) => q.where("recipes.id", "=", first.id))
      .orderBy("scans.added_at")
      .orderBy("scans.id")
      .execute();
    const scans = Map.groupBy(found, (scan) => scan.recipe_id);
    return rows.map((row) => toRecipe(row, scans.get(row.id) ?? []));
  }

  /** Adds their pages to imports. */
  private async toImports(
    rows: Selectable<Database["imports"]>[],
  ): Promise<Import[]> {
    if (rows.length === 0) return [];
    const found = await this.db
      .selectFrom("import_scans")
      .innerJoin("scans", "scans.id", "import_scans.scan_id")
      .selectAll("scans")
      .select("import_id")
      .where(
        "import_id",
        "in",
        rows.map(({ id }) => id),
      )
      .orderBy("position")
      .execute();
    const pages = Map.groupBy(found, (page) => page.import_id);
    return rows.map((row) => ({
      id: row.id,
      cookbookId: row.cookbook_id,
      addedBy: row.added_by,
      addedAt: new Date(row.added_at),
      pages: (pages.get(row.id) ?? []).map(toScan),
      progress: importProgressSchema.parse(JSON.parse(row.progress)),
      version: row.version,
    }));
  }

  private async transaction<T>(
    work: (tx: Transaction<Database>) => Promise<T>,
  ): Promise<T> {
    try {
      return await this.db.transaction().execute(work);
    } catch (error) {
      if (error instanceof Undo) return (error as Undo<T>).outcome;
      throw error;
    }
  }
}

/** @returns `false` if the email address is taken. */
async function insertAccount(
  tx: Transaction<Database>,
  { person, passwordHash, cookbookId, cookbookName }: NewAccount,
): Promise<boolean> {
  const inserted = await tx
    .insertInto("people")
    .values({
      id: person.id,
      name: person.name,
      email: person.email,
      password_hash: passwordHash,
      is_host: person.isHost ? 1 : 0,
      created_at: toText(person.createdAt),
    })
    .onConflict((c) => c.column("email").doNothing())
    .returning("id")
    .executeTakeFirst();
  if (!inserted) return false;
  await tx
    .insertInto("cookbooks")
    .values({
      id: cookbookId,
      name: cookbookName,
      person_id: person.id,
      family_id: null,
    })
    .execute();
  return true;
}

async function insertRecipes(
  tx: Transaction<Database>,
  recipes: Recipe[],
): Promise<void> {
  for (let i = 0; i < recipes.length; i += RECIPES_PER_INSERT) {
    const rows = recipes.slice(i, i + RECIPES_PER_INSERT).map(fromRecipe);
    await tx.insertInto("recipes").values(rows).execute();
  }
  for (const { id, scans } of recipes) {
    if (scans.length === 0) continue;
    const rows = scans.map((scan) => ({ recipe_id: id, scan_id: scan.id }));
    await tx.insertInto("recipe_scans").values(rows).execute();
  }
}

/** Deletes the invitation, so that only one of two requests can have it. */
function takeInvitation(
  tx: Transaction<Database>,
  tokenHash: string,
  now: Date,
) {
  return tx
    .deleteFrom("invitations")
    .where("token_hash", "=", tokenHash)
    .where("expires_at", ">", toText(now))
    .returning("family_id")
    .executeTakeFirst();
}

/**
 * Makes other changes to the family's owners wait for this transaction.
 * A write that changes nothing locks the row in every SQL database.
 */
async function lockFamily(
  tx: Transaction<Database>,
  familyId: string,
): Promise<void> {
  await tx
    .updateTable("families")
    .set((eb) => ({ id: eb.ref("id") }))
    .where("id", "=", familyId)
    .execute();
}

async function findRole(
  db: Kysely<Database>,
  familyId: string,
  personId: string,
): Promise<FamilyRole | null> {
  const row = await db
    .selectFrom("family_members")
    .select("role")
    .where("family_id", "=", familyId)
    .where("person_id", "=", personId)
    .executeTakeFirst();
  return row ? toRole(row.role) : null;
}

async function isLastOwner(
  tx: Transaction<Database>,
  familyId: string,
  personId: string,
): Promise<boolean> {
  const owners = await tx
    .selectFrom("family_members")
    .select("person_id")
    .where("family_id", "=", familyId)
    .where("role", "=", "owner")
    .execute();
  return owners.length === 1 && owners[0]?.person_id === personId;
}

async function removeInvitations(
  tx: Transaction<Database>,
  familyId: string,
  createdBy: string,
): Promise<void> {
  await tx
    .deleteFrom("invitations")
    .where("family_id", "=", familyId)
    .where("created_by", "=", createdBy)
    .execute();
}

function toText(date: Date): string {
  return date.toISOString();
}

function toRole(role: string): FamilyRole {
  return role === "owner" ? "owner" : "member";
}

function toPerson(row: Selectable<Database["people"]>): Person {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    isHost: row.is_host === 1,
    createdAt: new Date(row.created_at),
  };
}

function fromToken(token: PersonToken): Database["password_resets"] {
  return {
    token_hash: token.tokenHash,
    person_id: token.personId,
    expires_at: toText(token.expiresAt),
  };
}

function toFamily(row: Selectable<Database["families"]>): Family {
  return {
    id: row.id,
    name: row.name,
    createdAt: new Date(row.created_at),
  };
}

function fromFamily(family: Family): Database["families"] {
  return {
    id: family.id,
    name: family.name,
    created_at: toText(family.createdAt),
  };
}

function toCookbook(row: Selectable<Database["cookbooks"]>): Cookbook {
  const { id, name, person_id: personId, family_id: familyId } = row;
  if (personId !== null)
    return { id, name, owner: { kind: "person", personId } };
  if (familyId !== null)
    return { id, name, owner: { kind: "family", familyId } };
  throw new Error(`Cookbook ${id} has no owner.`);
}

function toShareLink(row: Selectable<Database["share_links"]>): ShareLink {
  return {
    secret: row.secret,
    cookbookId: row.cookbook_id,
    recipeId: row.recipe_id,
    showsScans: row.shows_scans === 1,
    createdBy: row.created_by,
    createdAt: new Date(row.created_at),
  };
}

function toScan(row: Selectable<Database["scans"]>): Scan {
  return {
    id: row.id,
    type: row.type as ScanType,
    addedAt: new Date(row.added_at),
    hash: row.hash,
  };
}

function toRecipe(
  row: Selectable<Database["recipes"]>,
  scans: Selectable<Database["scans"]>[],
): Recipe {
  return {
    id: row.id,
    cookbookId: row.cookbook_id,
    content: recipeContentSchema.parse(JSON.parse(row.content)),
    scans: scans.map(toScan),
    addedBy: row.added_by,
    addedAt: new Date(row.added_at),
    changedBy: row.changed_by,
    changedAt: new Date(row.changed_at),
    version: row.version,
    deletedAt: row.deleted_at === null ? null : new Date(row.deleted_at),
    copiedFrom: row.copied_from,
    photo:
      row.photo_id !== null && row.photo_small_id !== null
        ? { id: row.photo_id, smallId: row.photo_small_id }
        : null,
  };
}

function fromRecipe(recipe: Recipe): Database["recipes"] {
  return {
    id: recipe.id,
    cookbook_id: recipe.cookbookId,
    content: JSON.stringify(recipe.content),
    added_by: recipe.addedBy,
    added_at: toText(recipe.addedAt),
    changed_by: recipe.changedBy,
    changed_at: toText(recipe.changedAt),
    version: recipe.version,
    deleted_at: recipe.deletedAt === null ? null : toText(recipe.deletedAt),
    copied_from: recipe.copiedFrom,
    photo_id: recipe.photo?.id ?? null,
    photo_small_id: recipe.photo?.smallId ?? null,
  };
}
