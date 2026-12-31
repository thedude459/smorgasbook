import type { Person } from "../../../core/accounts/person";
import type { Family, FamilyRole } from "../../../core/families/family";
import type {
  DataStore,
  Invitation,
  NewAccount,
  NewSecondStep,
  PersonToken,
  RecipeEdit,
  StoredSession,
} from "../../../core/ports/data-store";
import type { Cookbook, CookbookOwner } from "../../../core/recipes/cookbook";
import type { Import } from "../../../core/recipes/import";
import type { DishPhoto, Recipe } from "../../../core/recipes/recipe";
import type { Scan } from "../../../core/recipes/scan";
import type { ShareLink } from "../../../core/sharing/share-link";

interface Account {
  person: Person;
  passwordHash: string;
}

interface Counter {
  count: number;
  expiresAt: Date;
}

/**
 * A data store for tests, which forgets everything when it is closed.
 *
 * It is not built on SQL, which keeps the port open to databases that are not
 * either. No method may use `await`: running without a pause is what makes
 * each one all or nothing.
 */
export class MemoryDataStore implements DataStore {
  private hostCreated = false;
  private readonly accounts = new Map<string, Account>();
  private readonly families = new Map<string, Family>();
  /** Family id, then person id. */
  private readonly members = new Map<string, Map<string, FamilyRole>>();
  private readonly cookbooks = new Map<string, Cookbook>();
  private readonly recipes = new Map<string, Recipe>();
  private readonly sessions = new Map<string, StoredSession>();
  /** By person. */
  private readonly secondSteps = new Map<string, NewSecondStep>();
  private readonly resets = new Map<string, PersonToken>();
  private readonly invitations = new Map<string, Invitation>();
  private readonly scans = new Map<string, Scan>();
  private readonly discardedScans = new Set<string>();
  private readonly imports = new Map<string, Import>();
  /** By the id of the recipe or cookbook each one opens. */
  private readonly links = new Map<string, ShareLink>();
  private readonly counters = new Map<string, Counter>();

  async createHost(account: NewAccount) {
    if (this.hostCreated) return false;
    this.hostCreated = true;
    this.insertAccount(account);
    return true;
  }

  async createAccount(account: NewAccount, invitationHash: string, now: Date) {
    const invitation = unexpired(this.invitations.get(invitationHash), now);
    if (!invitation) return "invalid-invitation";
    if (this.accountWith(account.person.email)) return "email-taken";
    this.invitations.delete(invitationHash);
    this.insertAccount(account);
    if (invitation.familyId !== null) {
      this.membersOf(invitation.familyId).set(account.person.id, "member");
    }
    return "created";
  }

  async findPerson(personId: string) {
    return structuredClone(this.accounts.get(personId)?.person ?? null);
  }

  async listPeople() {
    return structuredClone([...this.accounts.values()].map((a) => a.person));
  }

  async findCredentials(email: string) {
    const account = this.accountWith(email);
    if (!account) return null;
    return {
      personId: account.person.id,
      passwordHash: account.passwordHash,
    };
  }

  async removePerson(personId: string) {
    if (!this.accounts.has(personId)) return "missing";
    for (const familyId of this.members.keys()) {
      if (this.isLastOwner(familyId, personId)) return "last-owner";
    }
    this.accounts.delete(personId);
    this.secondSteps.delete(personId);
    for (const members of this.members.values()) members.delete(personId);
    this.removeCookbookOf({ kind: "person", personId });
    removeWhere(this.sessions, (s) => s.personId === personId);
    removeWhere(this.resets, (r) => r.personId === personId);
    removeWhere(this.invitations, (i) => i.createdBy === personId);
    removeWhere(this.imports, (i) => i.addedBy === personId);
    return "removed";
  }

  async addSession(session: StoredSession) {
    this.requirePerson(session.personId);
    this.sessions.set(session.tokenHash, structuredClone(session));
  }

  async findSession(tokenHash: string, now: Date) {
    const session = unexpired(this.sessions.get(tokenHash), now);
    const account = session && this.accounts.get(session.personId);
    return account
      ? structuredClone({ person: account.person, session })
      : null;
  }

  async extendSession(tokenHash: string, expiresAt: Date) {
    const session = this.sessions.get(tokenHash);
    if (session) session.expiresAt = new Date(expiresAt);
  }

  async removeSession(tokenHash: string) {
    this.sessions.delete(tokenHash);
  }

  async removeOtherSessions(personId: string, keepTokenHash: string) {
    removeWhere(
      this.sessions,
      (s) => s.personId === personId && s.tokenHash !== keepTokenHash,
    );
  }

  async addSecondStep(secondStep: NewSecondStep) {
    this.requirePerson(secondStep.personId);
    if (this.secondSteps.has(secondStep.personId)) return false;
    this.secondSteps.set(secondStep.personId, structuredClone(secondStep));
    return true;
  }

  async findSecondStep(personId: string) {
    const found = this.secondSteps.get(personId);
    if (!found) return null;
    return { key: found.key, backupCodesLeft: found.backupCodeHashes.length };
  }

  async useCodeStep(personId: string, step: number) {
    const found = this.secondSteps.get(personId);
    if (!found || step <= found.lastStep) return false;
    found.lastStep = step;
    return true;
  }

  async useBackupCode(personId: string, codeHash: string) {
    const codes = this.secondSteps.get(personId)?.backupCodeHashes ?? [];
    const index = codes.indexOf(codeHash);
    if (index < 0) return false;
    codes.splice(index, 1);
    return true;
  }

  async removeSecondStep(personId: string) {
    this.secondSteps.delete(personId);
  }

  async addPasswordReset(reset: PersonToken) {
    this.requirePerson(reset.personId);
    removeWhere(this.resets, (r) => r.personId === reset.personId);
    this.resets.set(reset.tokenHash, structuredClone(reset));
  }

  async findPasswordReset(tokenHash: string, now: Date) {
    return structuredClone(unexpired(this.resets.get(tokenHash), now));
  }

  async resetPassword(tokenHash: string, passwordHash: string, now: Date) {
    const reset = unexpired(this.resets.get(tokenHash), now);
    if (!reset) return false;
    this.resets.delete(tokenHash);
    this.requirePerson(reset.personId).passwordHash = passwordHash;
    removeWhere(this.sessions, (s) => s.personId === reset.personId);
    return true;
  }

  async addInvitation(invitation: Invitation) {
    this.requirePerson(invitation.createdBy);
    if (invitation.familyId !== null) this.membersOf(invitation.familyId);
    this.invitations.set(invitation.tokenHash, structuredClone(invitation));
  }

  async findInvitation(tokenHash: string, now: Date) {
    return structuredClone(unexpired(this.invitations.get(tokenHash), now));
  }

  async createFamily(
    family: Family,
    cookbook: { id: string; name: string },
    ownerId: string,
  ) {
    this.requirePerson(ownerId);
    this.families.set(family.id, structuredClone(family));
    this.members.set(family.id, new Map([[ownerId, "owner"]]));
    this.cookbooks.set(cookbook.id, {
      id: cookbook.id,
      name: cookbook.name,
      owner: { kind: "family", familyId: family.id },
    });
  }

  async findFamily(familyId: string) {
    return structuredClone(this.families.get(familyId) ?? null);
  }

  async joinFamily(personId: string, invitationHash: string, now: Date) {
    const invitation = unexpired(this.invitations.get(invitationHash), now);
    if (!invitation || invitation.familyId === null) {
      return "invalid-invitation";
    }
    const members = this.membersOf(invitation.familyId);
    if (members.has(personId)) return "already-member";
    this.requirePerson(personId);
    this.invitations.delete(invitationHash);
    members.set(personId, "member");
    return "joined";
  }

  async findFamilyRole(familyId: string, personId: string) {
    return this.members.get(familyId)?.get(personId) ?? null;
  }

  async listFamilyMembers(familyId: string) {
    const members = [...(this.members.get(familyId) ?? [])];
    return members.map(([personId, role]) => ({
      person: structuredClone(this.requirePerson(personId).person),
      role,
    }));
  }

  async listFamiliesOf(personId: string) {
    return [...this.families.values()].flatMap((family) => {
      const role = this.membersOf(family.id).get(personId);
      return role ? [{ family: structuredClone(family), role }] : [];
    });
  }

  async setFamilyRole(familyId: string, personId: string, role: FamilyRole) {
    const members = this.members.get(familyId);
    if (!members?.has(personId)) return "missing";
    if (role !== "owner") {
      if (this.isLastOwner(familyId, personId)) return "last-owner";
      this.removeInvitations(familyId, personId);
    }
    members.set(personId, role);
    return "changed";
  }

  async removeFamilyMember(familyId: string, personId: string) {
    const members = this.members.get(familyId);
    if (!members?.has(personId)) return "missing";
    if (this.isLastOwner(familyId, personId)) return "last-owner";
    this.removeInvitations(familyId, personId);
    members.delete(personId);
    const cookbook = this.cookbookOf({ kind: "family", familyId });
    removeWhere(
      this.imports,
      (i) => i.addedBy === personId && i.cookbookId === cookbook?.id,
    );
    return "removed";
  }

  async removeFamily(familyId: string) {
    if (!this.families.delete(familyId)) return false;
    this.members.delete(familyId);
    this.removeCookbookOf({ kind: "family", familyId });
    removeWhere(this.invitations, (i) => i.familyId === familyId);
    return true;
  }

  async findCookbook(cookbookId: string) {
    return structuredClone(this.cookbooks.get(cookbookId) ?? null);
  }

  async findCookbookOf(owner: CookbookOwner) {
    return structuredClone(this.cookbookOf(owner) ?? null);
  }

  async addRecipes(recipes: Recipe[]) {
    this.putRecipes(recipes);
  }

  /** Never waits, so that nothing can come in between. */
  private putRecipes(recipes: Recipe[]) {
    const ids = new Set(this.recipes.keys());
    for (const { id, cookbookId, scans, photo } of recipes) {
      if (ids.has(id)) throw new Error(`Recipe ${id} is there already.`);
      if (!this.cookbooks.has(cookbookId)) {
        throw new Error(`There is no cookbook ${cookbookId}.`);
      }
      for (const scan of scans) this.requireScan(scan.id);
      this.requirePhoto(photo);
      ids.add(id);
    }
    for (const recipe of recipes) {
      this.recipes.set(recipe.id, structuredClone(recipe));
    }
  }

  async findRecipe(cookbookId: string, recipeId: string) {
    const recipe = this.recipeIn(cookbookId, recipeId);
    return recipe?.deletedAt === null ? structuredClone(recipe) : null;
  }

  async listRecipes(cookbookId: string) {
    return this.recipesIn(cookbookId).filter((r) => r.deletedAt === null);
  }

  async listDeletedRecipes(cookbookId: string) {
    return this.recipesIn(cookbookId).filter((r) => r.deletedAt !== null);
  }

  async countRecipes(cookbookId: string) {
    return this.recipesIn(cookbookId).length;
  }

  async updateRecipe(edit: RecipeEdit) {
    const recipe = this.recipeIn(edit.cookbookId, edit.id);
    if (recipe?.deletedAt !== null) return "missing";
    if (recipe.version !== edit.version) return "changed";
    this.recipes.set(edit.id, {
      ...recipe,
      ...structuredClone(edit),
      version: edit.version + 1,
    });
    return "saved";
  }

  async deleteRecipe(cookbookId: string, recipeId: string, now: Date) {
    const recipe = this.recipeIn(cookbookId, recipeId);
    if (recipe?.deletedAt !== null) return false;
    recipe.deletedAt = new Date(now);
    return true;
  }

  async restoreRecipe(cookbookId: string, recipeId: string) {
    const recipe = this.recipeIn(cookbookId, recipeId);
    if (!recipe || recipe.deletedAt === null) return false;
    recipe.deletedAt = null;
    return true;
  }

  async clearDeletedRecipes(cookbookId: string, before: Date) {
    removeWhere(
      this.recipes,
      (r) =>
        r.cookbookId === cookbookId &&
        r.deletedAt !== null &&
        r.deletedAt < before,
    );
    removeWhere(
      this.links,
      (l) => l.recipeId !== null && !this.recipes.has(l.recipeId),
    );
  }

  async addScan(scan: Scan) {
    this.scans.set(scan.id, structuredClone(scan));
  }

  async attachScan(cookbookId: string, recipeId: string, scanId: string) {
    const recipe = this.recipeIn(cookbookId, recipeId);
    if (recipe?.deletedAt !== null) return false;
    recipe.scans.push(structuredClone(this.requireScan(scanId)));
    return true;
  }

  async detachScan(cookbookId: string, recipeId: string, scanId: string) {
    const recipe = this.recipeIn(cookbookId, recipeId);
    if (recipe?.deletedAt !== null) return false;
    const kept = recipe.scans.filter(({ id }) => id !== scanId);
    if (kept.length === recipe.scans.length) return false;
    recipe.scans = kept;
    return true;
  }

  async setPhoto(
    cookbookId: string,
    recipeId: string,
    photo: DishPhoto | null,
  ) {
    const recipe = this.recipeIn(cookbookId, recipeId);
    if (recipe?.deletedAt !== null) return false;
    this.requirePhoto(photo);
    recipe.photo = structuredClone(photo);
    return true;
  }

  async discardUnusedScans(addedBefore: Date) {
    const used = new Set([
      ...[...this.recipes.values()].flatMap(({ scans, photo }) => [
        ...scans.map(({ id }) => id),
        ...(photo ? [photo.id, photo.smallId] : []),
      ]),
      ...[...this.imports.values()].flatMap(({ pages }) =>
        pages.map(({ id }) => id),
      ),
    ]);
    for (const { id, addedAt } of this.scans.values()) {
      if (used.has(id) || addedAt >= addedBefore) continue;
      this.scans.delete(id);
      this.discardedScans.add(id);
    }
    return [...this.discardedScans];
  }

  async forgetDiscardedScans(ids: string[]) {
    for (const id of ids) this.discardedScans.delete(id);
  }

  async addImport(added: Omit<Import, "pages">) {
    this.requirePerson(added.addedBy);
    if (!this.cookbooks.has(added.cookbookId)) {
      throw new Error(`There is no cookbook ${added.cookbookId}.`);
    }
    this.imports.set(added.id, { ...structuredClone(added), pages: [] });
  }

  async setImportPage(importId: string, position: number, scanId: string) {
    const scan = structuredClone(this.requireScan(scanId));
    const found = this.imports.get(importId);
    if (!found) return false;
    found.pages[position] = scan;
    return true;
  }

  async findImport(importId: string) {
    return structuredClone(this.imports.get(importId) ?? null);
  }

  async listImports(personId: string) {
    const all = [...this.imports.values()];
    return structuredClone(all.filter((each) => each.addedBy === personId));
  }

  async changeImport(
    changed: Pick<Import, "id" | "version" | "progress" | "pages">,
    recipe?: Recipe,
  ) {
    const found = this.imports.get(changed.id);
    if (found?.version !== changed.version) return false;
    // It throws before it changes anything.
    if (recipe) this.putRecipes([recipe]);
    found.progress = structuredClone(changed.progress);
    found.pages.length = Math.min(found.pages.length, changed.pages.length);
    found.version += 1;
    return true;
  }

  async removeImport(importId: string) {
    this.imports.delete(importId);
  }

  async addShareLink(link: ShareLink) {
    const opensId = link.recipeId ?? link.cookbookId;
    if (!this.links.has(opensId)) this.links.set(opensId, { ...link });
    return { ...this.links.get(opensId)! };
  }

  async findShareLink(secret: string) {
    const links = [...this.links.values()];
    return structuredClone(links.find((l) => l.secret === secret) ?? null);
  }

  async listShareLinks(cookbookId: string) {
    const links = [...this.links.values()];
    return structuredClone(links.filter((l) => l.cookbookId === cookbookId));
  }

  async setLinkShowsScans(
    cookbookId: string,
    recipeId: string | null,
    showsScans: boolean,
  ) {
    const link = this.links.get(recipeId ?? cookbookId);
    if (link?.cookbookId !== cookbookId || link.recipeId !== recipeId)
      return false;
    link.showsScans = showsScans;
    return true;
  }

  async removeShareLink(cookbookId: string, recipeId: string | null) {
    removeWhere(
      this.links,
      (l) => l.cookbookId === cookbookId && l.recipeId === recipeId,
    );
  }

  async countUp(key: string, now: Date, expiresAt: Date) {
    const counter = unexpired(this.counters.get(key), now) ?? {
      count: 0,
      expiresAt: new Date(expiresAt),
    };
    counter.count += 1;
    this.counters.set(key, counter);
    return counter.count;
  }

  async readCount(key: string, now: Date) {
    return unexpired(this.counters.get(key), now)?.count ?? 0;
  }

  async resetCount(key: string) {
    this.counters.delete(key);
  }

  async clearExpired(now: Date) {
    const expired = (item: { expiresAt: Date }) => item.expiresAt <= now;
    removeWhere(this.sessions, expired);
    removeWhere(this.invitations, expired);
    removeWhere(this.resets, expired);
    removeWhere(this.counters, expired);
  }

  async close() {
    // Nothing is open.
  }

  private insertAccount(account: NewAccount): void {
    const { person, passwordHash, cookbookId, cookbookName } = account;
    this.accounts.set(person.id, {
      person: structuredClone(person),
      passwordHash,
    });
    this.cookbooks.set(cookbookId, {
      id: cookbookId,
      name: cookbookName,
      owner: { kind: "person", personId: person.id },
    });
  }

  private accountWith(email: string): Account | undefined {
    return [...this.accounts.values()].find((a) => a.person.email === email);
  }

  private cookbookOf(owner: CookbookOwner): Cookbook | undefined {
    const key = ownerKey(owner);
    return [...this.cookbooks.values()].find((c) => ownerKey(c.owner) === key);
  }

  private requirePerson(personId: string): Account {
    const account = this.accounts.get(personId);
    if (!account) throw new Error(`There is no person ${personId}.`);
    return account;
  }

  private membersOf(familyId: string): Map<string, FamilyRole> {
    const members = this.members.get(familyId);
    if (!members) throw new Error(`There is no family ${familyId}.`);
    return members;
  }

  private requirePhoto(photo: DishPhoto | null): void {
    if (!photo) return;
    this.requireScan(photo.id);
    this.requireScan(photo.smallId);
  }

  private requireScan(scanId: string): Scan {
    const scan = this.scans.get(scanId);
    if (!scan) throw new Error(`There is no scan ${scanId}.`);
    return scan;
  }

  private removeCookbookOf(owner: CookbookOwner): void {
    const cookbook = this.cookbookOf(owner);
    if (!cookbook) return;
    this.cookbooks.delete(cookbook.id);
    removeWhere(this.recipes, (r) => r.cookbookId === cookbook.id);
    removeWhere(this.links, (l) => l.cookbookId === cookbook.id);
    removeWhere(this.imports, (i) => i.cookbookId === cookbook.id);
  }

  private isLastOwner(familyId: string, personId: string): boolean {
    const owners = [...this.membersOf(familyId)].filter(
      ([, role]) => role === "owner",
    );
    return owners.length === 1 && owners[0]?.[0] === personId;
  }

  private removeInvitations(familyId: string, createdBy: string): void {
    removeWhere(
      this.invitations,
      (i) => i.familyId === familyId && i.createdBy === createdBy,
    );
  }

  private recipeIn(cookbookId: string, recipeId: string): Recipe | undefined {
    const recipe = this.recipes.get(recipeId);
    return recipe?.cookbookId === cookbookId ? recipe : undefined;
  }

  private recipesIn(cookbookId: string): Recipe[] {
    const recipes = [...this.recipes.values()];
    return structuredClone(recipes.filter((r) => r.cookbookId === cookbookId));
  }
}

function unexpired<T extends { expiresAt: Date }>(
  item: T | undefined,
  now: Date,
): T | null {
  return item && item.expiresAt > now ? item : null;
}

function removeWhere<T>(
  items: Map<string, T>,
  matches: (item: T) => boolean,
): void {
  for (const [key, item] of items) if (matches(item)) items.delete(key);
}

function ownerKey(owner: CookbookOwner): string {
  return owner.kind === "person"
    ? `person ${owner.personId}`
    : `family ${owner.familyId}`;
}
