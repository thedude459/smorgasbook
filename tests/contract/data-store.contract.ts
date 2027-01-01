import { randomUUID } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type {
  DataStore,
  Invitation,
  NewAccount,
  RecipeEdit,
  StoredSession,
} from "../../src/core/ports/data-store";
import type { Import, ImportProgress } from "../../src/core/recipes/import";
import {
  recipeContentSchema,
  type Recipe,
} from "../../src/core/recipes/recipe";
import type { Scan } from "../../src/core/recipes/scan";

const now = new Date("2026-03-01T12:00:00.000Z");
const later = new Date("2026-03-08T12:00:00.000Z");
const muchLater = new Date("2026-06-01T12:00:00.000Z");

/**
 * What every data store must do. Run it against each adapter.
 *
 * @param open - gives a new, empty store each time
 */
export function describeDataStore(
  name: string,
  open: () => Promise<DataStore>,
): void {
  describe(`${name} data store`, () => {
    let store: DataStore;

    beforeEach(async () => {
      store = await open();
    });

    afterEach(async () => {
      await store.close();
    });

    async function addHost(): Promise<NewAccount> {
      const host = newAccount({ isHost: true });
      expect(await store.createHost(host)).toBe(true);
      return host;
    }

    async function findPersonBySession(tokenHash: string, when: Date) {
      const found = await store.findSession(tokenHash, when);
      return found?.person ?? null;
    }

    async function invite(
      createdBy: string,
      familyId: string | null = null,
    ): Promise<Invitation> {
      const invitation = {
        tokenHash: randomUUID(),
        familyId,
        createdBy,
        expiresAt: later,
      };
      await store.addInvitation(invitation);
      return invitation;
    }

    /** Adds someone who joined by invitation, and perhaps a family. */
    async function addPerson(
      invitedBy: NewAccount,
      familyId: string | null = null,
    ): Promise<NewAccount> {
      const account = newAccount();
      const { tokenHash } = await invite(invitedBy.person.id, familyId);
      expect(await store.createAccount(account, tokenHash, now)).toBe(
        "created",
      );
      return account;
    }

    async function addFamily(owner: NewAccount) {
      const family = { id: randomUUID(), name: "Test family", createdAt: now };
      const cookbook = { id: randomUUID(), name: "Test family cookbook" };
      await store.createFamily(family, cookbook, owner.person.id);
      return { family, cookbook };
    }

    describe("accounts", () => {
      it("creates the host with a personal cookbook (ACC-5)", async () => {
        const host = await addHost();
        expect(await store.findPerson(host.person.id)).toEqual(host.person);
        const cookbook = {
          id: host.cookbookId,
          name: host.cookbookName,
          owner: { kind: "person", personId: host.person.id },
        };
        expect(await store.findCookbook(host.cookbookId)).toEqual(cookbook);
        expect(
          await store.findCookbookOf({
            kind: "person",
            personId: host.person.id,
          }),
        ).toEqual(cookbook);
      });

      it("creates only one host, even when two are asked for together (ACC-5)", async () => {
        const results = await Promise.all([
          store.createHost(newAccount({ isHost: true })),
          store.createHost(newAccount({ isHost: true })),
        ]);
        expect(results.sort()).toEqual([false, true]);
        expect(await store.listPeople()).toHaveLength(1);
      });

      it("does not create a second host after the first is gone (ACC-5)", async () => {
        const host = await addHost();
        await store.removePerson(host.person.id);
        expect(await store.createHost(newAccount({ isHost: true }))).toBe(
          false,
        );
      });

      it("creates an account from an invitation, once (ACC-1)", async () => {
        const host = await addHost();
        const { tokenHash } = await invite(host.person.id);
        const guest = newAccount();
        expect(await store.createAccount(guest, tokenHash, now)).toBe(
          "created",
        );
        expect(await store.createAccount(newAccount(), tokenHash, now)).toBe(
          "invalid-invitation",
        );
        expect(await store.listPeople()).toHaveLength(2);
        expect(await store.findPerson(guest.person.id)).toEqual(guest.person);
      });

      it("lets only one of two people use the same invitation (ACC-1)", async () => {
        const host = await addHost();
        const { tokenHash } = await invite(host.person.id);
        const results = await Promise.all([
          store.createAccount(newAccount(), tokenHash, now),
          store.createAccount(newAccount(), tokenHash, now),
        ]);
        expect(results.sort()).toEqual(["created", "invalid-invitation"]);
        expect(await store.listPeople()).toHaveLength(2);
      });

      it("refuses an unknown or expired invitation (ACC-1)", async () => {
        const host = await addHost();
        const { tokenHash } = await invite(host.person.id);
        expect(await store.createAccount(newAccount(), "unknown", now)).toBe(
          "invalid-invitation",
        );
        expect(await store.createAccount(newAccount(), tokenHash, later)).toBe(
          "invalid-invitation",
        );
      });

      it("keeps the invitation when the email address is taken", async () => {
        const host = await addHost();
        const { tokenHash } = await invite(host.person.id);
        const copycat = newAccount({ email: host.person.email });
        expect(await store.createAccount(copycat, tokenHash, now)).toBe(
          "email-taken",
        );
        expect(await store.findPerson(copycat.person.id)).toBeNull();
        expect(await store.createAccount(newAccount(), tokenHash, now)).toBe(
          "created",
        );
      });

      it("finds the password hash by email address (ACC-2)", async () => {
        const host = await addHost();
        expect(await store.findCredentials(host.person.email)).toEqual({
          personId: host.person.id,
          passwordHash: host.passwordHash,
        });
        expect(await store.findCredentials("nobody@example.com")).toBeNull();
      });

      it("removes an account with everything that is only theirs (ACC-6)", async () => {
        const host = await addHost();
        const person = await addPerson(host);
        const {
          person: { id },
          cookbookId,
        } = person;
        const session = sessionOf(id);
        const reset = token(id);
        await store.addSession(session);
        await store.addPasswordReset(reset);
        await store.addRecipes([newRecipe(cookbookId, id)]);

        expect(await store.removePerson(id)).toBe("removed");

        expect(await store.findPerson(id)).toBeNull();
        expect(await store.findCredentials(person.person.email)).toBeNull();
        expect(await findPersonBySession(session.tokenHash, now)).toBeNull();
        expect(await store.findPasswordReset(reset.tokenHash, now)).toBeNull();
        expect(await store.findCookbook(cookbookId)).toBeNull();
        expect(await store.listRecipes(cookbookId)).toEqual([]);
        expect(await store.removePerson(id)).toBe("missing");
      });

      it("cancels the invitations of a removed person", async () => {
        const host = await addHost();
        const person = await addPerson(host);
        const { tokenHash } = await invite(person.person.id);
        await store.removePerson(person.person.id);
        expect(await store.findInvitation(tokenHash, now)).toBeNull();
      });
    });

    describe("sessions and password resets", () => {
      it("finds who a session belongs to until it expires", async () => {
        const host = await addHost();
        const session = sessionOf(host.person.id);
        await store.addSession(session);
        expect(await findPersonBySession(session.tokenHash, now)).toEqual(
          host.person,
        );
        expect(await findPersonBySession(session.tokenHash, later)).toBeNull();
      });

      it("ends one session without ending the others", async () => {
        const host = await addHost();
        const [phone, laptop] = [
          sessionOf(host.person.id),
          sessionOf(host.person.id),
        ];
        await store.addSession(phone);
        await store.addSession(laptop);
        await store.removeSession(phone.tokenHash);
        expect(await findPersonBySession(phone.tokenHash, now)).toBeNull();
        expect(await findPersonBySession(laptop.tokenHash, now)).not.toBeNull();
      });

      it("extends a session, unless it was ended meanwhile", async () => {
        const host = await addHost();
        const [used, ended] = [
          sessionOf(host.person.id),
          sessionOf(host.person.id),
        ];
        await store.addSession(used);
        await store.addSession(ended);
        await store.removeSession(ended.tokenHash);
        await store.extendSession(used.tokenHash, muchLater);
        await store.extendSession(ended.tokenHash, muchLater);
        expect(await store.findSession(used.tokenHash, later)).toEqual({
          person: host.person,
          session: { ...used, expiresAt: muchLater },
        });
        expect(await store.findSession(ended.tokenHash, now)).toBeNull();
      });

      it("ends a person's other sessions, and nobody else's", async () => {
        const host = await addHost();
        const guest = await addPerson(host);
        const [kept, lost, guests] = [
          sessionOf(host.person.id),
          sessionOf(host.person.id),
          sessionOf(guest.person.id),
        ];
        for (const each of [kept, lost, guests]) await store.addSession(each);
        await store.removeOtherSessions(host.person.id, kept.tokenHash);
        expect(await store.findSession(lost.tokenHash, now)).toBeNull();
        expect(await store.findSession(kept.tokenHash, now)).not.toBeNull();
        expect(await store.findSession(guests.tokenHash, now)).not.toBeNull();
      });

      it("resets a password once, and ends every session (ACC-4)", async () => {
        const host = await addHost();
        const session = sessionOf(host.person.id);
        const reset = token(host.person.id);
        await store.addSession(session);
        await store.addPasswordReset(reset);
        expect(await store.findPasswordReset(reset.tokenHash, now)).toEqual(
          reset,
        );

        const results = await Promise.all([
          store.resetPassword(reset.tokenHash, "new hash", now),
          store.resetPassword(reset.tokenHash, "new hash", now),
        ]);

        expect(results.sort()).toEqual([false, true]);
        expect(await store.findCredentials(host.person.email)).toEqual({
          personId: host.person.id,
          passwordHash: "new hash",
        });
        expect(await findPersonBySession(session.tokenHash, now)).toBeNull();
      });

      it("refuses an expired or replaced reset (ACC-4)", async () => {
        const host = await addHost();
        const [first, second] = [token(host.person.id), token(host.person.id)];
        await store.addPasswordReset(first);
        await store.addPasswordReset(second);
        expect(await store.resetPassword(first.tokenHash, "x", now)).toBe(
          false,
        );
        expect(await store.resetPassword(second.tokenHash, "x", later)).toBe(
          false,
        );
        expect(await store.findPasswordReset(second.tokenHash, later)).toBe(
          null,
        );
      });
    });

    describe("second steps (ACC-10)", () => {
      async function turnOn() {
        const { person } = await addHost();
        const secondStep = {
          personId: person.id,
          key: "KEY",
          lastStep: 60_000_000,
          backupCodeHashes: ["one", "two"],
        };
        expect(await store.addSecondStep(secondStep)).toBe(true);
        return secondStep;
      }

      it("keeps one for each person until it is removed", async () => {
        const secondStep = await turnOn();
        const { personId } = secondStep;
        const found = { key: "KEY", backupCodesLeft: 2 };
        expect(await store.findSecondStep(personId)).toEqual(found);
        expect(await store.findSecondStep("nobody")).toBeNull();
        const another = {
          ...secondStep,
          key: "OTHER",
          backupCodeHashes: ["x"],
        };
        expect(await store.addSecondStep(another)).toBe(false);
        expect(await store.findSecondStep(personId)).toEqual(found);

        await store.removeSecondStep(personId);
        await store.removeSecondStep(personId);
        expect(await store.findSecondStep(personId)).toBeNull();
        expect(await store.useBackupCode(personId, "one")).toBe(false);
        expect(await store.addSecondStep(another)).toBe(true);
      });

      it("uses up each code once, also when two come together", async () => {
        const { personId, lastStep } = await turnOn();
        expect(await store.useCodeStep(personId, lastStep)).toBe(false);
        const steps = await Promise.all([
          store.useCodeStep(personId, lastStep + 2),
          store.useCodeStep(personId, lastStep + 2),
        ]);
        expect(steps.sort()).toEqual([false, true]);
        expect(await store.useCodeStep(personId, lastStep + 1)).toBe(false);
        expect(await store.useCodeStep("nobody", lastStep + 3)).toBe(false);

        const codes = await Promise.all([
          store.useBackupCode(personId, "one"),
          store.useBackupCode(personId, "one"),
        ]);
        expect(codes.sort()).toEqual([false, true]);
        expect(await store.useBackupCode("nobody", "two")).toBe(false);
        expect(await store.findSecondStep(personId)).toMatchObject({
          backupCodesLeft: 1,
        });
      });

      it("goes with the account (ACC-6)", async () => {
        const { personId } = await turnOn();
        await store.removePerson(personId);
        expect(await store.findSecondStep(personId)).toBeNull();
      });
    });

    describe("families", () => {
      it("starts a family with an owner and a cookbook (FAM-1)", async () => {
        const host = await addHost();
        const { family, cookbook } = await addFamily(host);
        expect(await store.findFamily(family.id)).toEqual(family);
        expect(await store.findFamilyRole(family.id, host.person.id)).toBe(
          "owner",
        );
        expect(
          await store.findCookbookOf({ kind: "family", familyId: family.id }),
        ).toEqual({
          ...cookbook,
          owner: { kind: "family", familyId: family.id },
        });
      });

      it("creates nothing when the owner does not exist", async () => {
        const family = { id: randomUUID(), name: "Nobody's", createdAt: now };
        const cookbook = { id: randomUUID(), name: "Nobody's cookbook" };
        await expect(
          store.createFamily(family, cookbook, randomUUID()),
        ).rejects.toThrow();
        expect(await store.findFamily(family.id)).toBeNull();
        expect(await store.findCookbook(cookbook.id)).toBeNull();
      });

      it("adds a new person through a family invitation (FAM-2)", async () => {
        const host = await addHost();
        const { family } = await addFamily(host);
        const person = await addPerson(host, family.id);
        expect(await store.findFamilyRole(family.id, person.person.id)).toBe(
          "member",
        );
      });

      it("adds someone who has an account, once for each invitation (FAM-2)", async () => {
        const host = await addHost();
        const { family } = await addFamily(host);
        const [first, second] = [await addPerson(host), await addPerson(host)];
        const invitation = await invite(host.person.id, family.id);
        expect(await store.findInvitation(invitation.tokenHash, now)).toEqual(
          invitation,
        );
        const results = await Promise.all(
          [first, second].map(({ person }) =>
            store.joinFamily(person.id, invitation.tokenHash, now),
          ),
        );
        expect(results.sort()).toEqual(["invalid-invitation", "joined"]);
        expect(await store.listFamilyMembers(family.id)).toHaveLength(2);
      });

      it("refuses an expired invitation, or one for the site alone (FAM-2)", async () => {
        const host = await addHost();
        const { family } = await addFamily(host);
        const person = await addPerson(host);
        const forFamily = await invite(host.person.id, family.id);
        const forSite = await invite(host.person.id);
        const { id } = person.person;
        expect(await store.joinFamily(id, forFamily.tokenHash, later)).toBe(
          "invalid-invitation",
        );
        expect(await store.joinFamily(id, forSite.tokenHash, now)).toBe(
          "invalid-invitation",
        );
        expect(await store.findInvitation(forSite.tokenHash, now)).toEqual(
          forSite,
        );
      });

      it("keeps the invitation when an owner opens their own link", async () => {
        const host = await addHost();
        const { family } = await addFamily(host);
        const { tokenHash } = await invite(host.person.id, family.id);
        expect(await store.joinFamily(host.person.id, tokenHash, now)).toBe(
          "already-member",
        );
        expect(await store.findFamilyRole(family.id, host.person.id)).toBe(
          "owner",
        );
        expect(await store.findInvitation(tokenHash, now)).not.toBeNull();
      });

      it("keeps several families apart (FAM-3)", async () => {
        const host = await addHost();
        const first = await addFamily(host);
        const second = await addFamily(host);
        const person = await addPerson(host, first.family.id);
        const { id } = person.person;
        expect(await store.findFamilyRole(second.family.id, id)).toBeNull();
        expect(await store.listFamiliesOf(id)).toEqual([
          { family: first.family, role: "member" },
        ]);
        expect(await store.listFamiliesOf(host.person.id)).toHaveLength(2);
        expect(await store.listFamilyMembers(second.family.id)).toEqual([
          { person: host.person, role: "owner" },
        ]);
      });

      it("removes a member but keeps their recipes (FAM-4)", async () => {
        const host = await addHost();
        const { family, cookbook } = await addFamily(host);
        const person = await addPerson(host, family.id);
        const { id } = person.person;
        const recipe = newRecipe(cookbook.id, id);
        await store.addRecipes([recipe]);

        expect(await store.removeFamilyMember(family.id, id)).toBe("removed");
        expect(await store.findFamilyRole(family.id, id)).toBeNull();
        expect(await store.removeFamilyMember(family.id, id)).toBe("missing");
        expect(await store.removePerson(id)).toBe("removed");
        expect(await store.findRecipe(cookbook.id, recipe.id)).toEqual(recipe);
      });

      it("always keeps an owner (FAM-5)", async () => {
        const host = await addHost();
        const { family } = await addFamily(host);
        const { id } = host.person;
        expect(await store.removeFamilyMember(family.id, id)).toBe(
          "last-owner",
        );
        expect(await store.setFamilyRole(family.id, id, "member")).toBe(
          "last-owner",
        );
        expect(await store.removePerson(id)).toBe("last-owner");
        expect(await store.findFamilyRole(family.id, id)).toBe("owner");
        expect(await store.findPerson(id)).toEqual(host.person);
      });

      it("lets an owner hand over and leave (FAM-5)", async () => {
        const host = await addHost();
        const { family } = await addFamily(host);
        const next = await addPerson(host, family.id);
        expect(
          await store.setFamilyRole(family.id, next.person.id, "owner"),
        ).toBe("changed");
        expect(await store.removeFamilyMember(family.id, host.person.id)).toBe(
          "removed",
        );
        expect(
          await store.setFamilyRole(family.id, host.person.id, "owner"),
        ).toBe("missing");
      });

      it("keeps an owner when both leave in different ways at once (FAM-5)", async () => {
        const host = await addHost();
        const { family } = await addFamily(host);
        const other = await addPerson(host, family.id);
        await store.setFamilyRole(family.id, other.person.id, "owner");
        const results = await Promise.all([
          store.removeFamilyMember(family.id, host.person.id),
          store.removePerson(other.person.id),
        ]);
        expect(results.sort()).toEqual(["last-owner", "removed"]);
        const members = await store.listFamilyMembers(family.id);
        expect(members.map((m) => m.role)).toEqual(["owner"]);
      });

      it.each(["demoted", "removed"])(
        "cancels a family's invitations made by an owner who is %s",
        async (how) => {
          const host = await addHost();
          const { family } = await addFamily(host);
          const other = await addPerson(host, family.id);
          const { id } = other.person;
          await store.setFamilyRole(family.id, id, "owner");
          const theirs = await invite(id, family.id);
          const hosts = await invite(host.person.id, family.id);
          await (how === "demoted"
            ? store.setFamilyRole(family.id, id, "member")
            : store.removeFamilyMember(family.id, id));
          expect(await store.findInvitation(theirs.tokenHash, now)).toBeNull();
          expect(
            await store.findInvitation(hosts.tokenHash, now),
          ).not.toBeNull();
        },
      );
    });

    describe("deleting a family (FAM-6)", () => {
      it("removes everything in it, and nothing else", async () => {
        const host = await addHost();
        const { family, cookbook } = await addFamily(host);
        const kept = await addFamily(host);
        const recipe = newRecipe(cookbook.id, host.person.id);
        const keptRecipe = newRecipe(kept.cookbook.id, host.person.id);
        const own = newRecipe(host.cookbookId, host.person.id);
        await store.addRecipes([recipe, keptRecipe, own]);
        const { tokenHash } = await invite(host.person.id, family.id);

        expect(await store.removeFamily(family.id)).toBe(true);
        expect(await store.removeFamily(family.id)).toBe(false);

        expect(await store.findFamily(family.id)).toBeNull();
        expect(await store.findCookbook(cookbook.id)).toBeNull();
        expect(await store.listRecipes(cookbook.id)).toEqual([]);
        expect(await store.findInvitation(tokenHash, now)).toBeNull();
        expect(await store.listFamiliesOf(host.person.id)).toEqual([
          { family: kept.family, role: "owner" },
        ]);
        expect(await store.listRecipes(kept.cookbook.id)).toHaveLength(1);
        expect(await store.listRecipes(host.cookbookId)).toHaveLength(1);
      });
    });

    describe("recipes", () => {
      it("keeps every word as written (BOOK-1, BOOK-3, LANG-1)", async () => {
        const { cookbookId, person } = await addHost();
        const recipe: Recipe = {
          ...newRecipe(cookbookId, person.id),
          content: {
            title: "Köttbullar 'à la maison' — 1½ \"batch\" 🧆",
            fromPerson: "Test Grandmother",
            description: "First line\nSecond line; drop table recipes;--",
            servings: "4 to 6",
            prepTime: "about an hour",
            cookTime: "until golden",
            ingredients: ["butter the size of an egg", "  1 dl mjölk", ""],
            steps: ["Brown the butter.", "Stir\tin the milk."],
            notes: "\\ %s ${x}",
            tags: ["jul", "Noël"],
            language: "sv",
            unsure: [
              {
                field: "ingredients",
                text: "  1 dl mjölk",
                otherReadings: ["  7 dl mjölk"],
                place: {
                  scanId: "a-scan",
                  top: 12.5,
                  bottom: 20,
                  left: 5,
                  right: 30,
                },
              },
            ],
          },
          copiedFrom: "another-recipe",
        };
        await store.addRecipes([recipe]);
        expect(await store.findRecipe(cookbookId, recipe.id)).toEqual(recipe);
        expect(await store.listRecipes(cookbookId)).toEqual([recipe]);
      });

      it("finds a recipe only through its own cookbook (SHR-1)", async () => {
        const host = await addHost();
        const other = await addPerson(host);
        const recipe = newRecipe(host.cookbookId, host.person.id);
        await store.addRecipes([recipe]);
        const wrong = other.cookbookId;
        expect(await store.findRecipe(wrong, recipe.id)).toBeNull();
        expect(await store.listRecipes(wrong)).toEqual([]);
        expect(await store.deleteRecipe(wrong, recipe.id, now)).toBe(false);
        expect(
          await store.updateRecipe({ ...edit(recipe), cookbookId: wrong }),
        ).toBe("missing");
        await store.deleteRecipe(host.cookbookId, recipe.id, now);
        expect(await store.restoreRecipe(wrong, recipe.id)).toBe(false);
        await store.clearDeletedRecipes(wrong, muchLater);
        expect(await store.listDeletedRecipes(host.cookbookId)).toHaveLength(1);
      });

      it("adds many recipes, or none if one cannot be added (BOOK-9)", async () => {
        const { cookbookId, person } = await addHost();
        const many = Array.from({ length: 1201 }, () =>
          newRecipe(cookbookId, person.id),
        );
        const last = many.at(-1)!;
        await expect(store.addRecipes([...many, last])).rejects.toThrow();
        expect(await store.listRecipes(cookbookId)).toEqual([]);
        await store.addRecipes(many);
        expect(await store.listRecipes(cookbookId)).toHaveLength(1201);
        await store.addRecipes([]);
      });

      it("refuses a recipe for a cookbook that does not exist", async () => {
        const { person } = await addHost();
        await expect(
          store.addRecipes([newRecipe(randomUUID(), person.id)]),
        ).rejects.toThrow();
      });

      it("saves an edit and remembers who made it (SHR-2)", async () => {
        const host = await addHost();
        const recipe = newRecipe(host.cookbookId, "someone-else");
        await store.addRecipes([recipe]);
        const change = {
          ...edit(recipe),
          content: { ...recipe.content, title: "Better title" },
          changedBy: host.person.id,
          changedAt: later,
        };
        expect(await store.updateRecipe(change)).toBe("saved");
        expect(await store.findRecipe(host.cookbookId, recipe.id)).toEqual({
          ...recipe,
          content: change.content,
          changedBy: host.person.id,
          changedAt: later,
          version: 2,
        });
      });

      it("refuses the second of two edits made together (BOOK-2)", async () => {
        const { cookbookId, person } = await addHost();
        const recipe = newRecipe(cookbookId, person.id);
        await store.addRecipes([recipe]);
        const results = await Promise.all([
          store.updateRecipe(edit(recipe)),
          store.updateRecipe(edit(recipe)),
        ]);
        expect(results.sort()).toEqual(["changed", "saved"]);
        const saved = await store.findRecipe(cookbookId, recipe.id);
        expect(saved?.version).toBe(2);
      });

      it("deletes and restores a recipe (BOOK-10)", async () => {
        const { cookbookId, person } = await addHost();
        const recipe = newRecipe(cookbookId, person.id);
        await store.addRecipes([recipe]);
        expect(await store.restoreRecipe(cookbookId, recipe.id)).toBe(false);

        expect(await store.deleteRecipe(cookbookId, recipe.id, now)).toBe(true);
        expect(await store.deleteRecipe(cookbookId, recipe.id, later)).toBe(
          false,
        );
        expect(await store.findRecipe(cookbookId, recipe.id)).toBeNull();
        expect(await store.listRecipes(cookbookId)).toEqual([]);
        expect(await store.listDeletedRecipes(cookbookId)).toEqual([
          { ...recipe, deletedAt: now },
        ]);
        expect(await store.updateRecipe(edit(recipe))).toBe("missing");

        expect(await store.restoreRecipe(cookbookId, recipe.id)).toBe(true);
        expect(await store.findRecipe(cookbookId, recipe.id)).toEqual(recipe);
      });

      it("clears only recipes deleted before a given time (BOOK-10)", async () => {
        const { cookbookId, person } = await addHost();
        const [old, recent, kept] = [
          newRecipe(cookbookId, person.id),
          newRecipe(cookbookId, person.id),
          newRecipe(cookbookId, person.id),
        ];
        await store.addRecipes([old, recent, kept]);
        await store.deleteRecipe(cookbookId, old.id, now);
        await store.deleteRecipe(cookbookId, recent.id, later);
        await store.clearDeletedRecipes(cookbookId, later);
        const deleted = await store.listDeletedRecipes(cookbookId);
        expect(deleted.map((r) => r.id)).toEqual([recent.id]);
        expect(await store.listRecipes(cookbookId)).toEqual([kept]);
      });

      it("counts the recipes in one cookbook, deleted ones too (BOOK-16)", async () => {
        const { cookbookId, person } = await addHost();
        const [kept, deleted] = [
          newRecipe(cookbookId, person.id),
          newRecipe(cookbookId, person.id),
        ];
        await store.addRecipes([kept, deleted]);
        await store.deleteRecipe(cookbookId, deleted.id, now);
        expect(await store.countRecipes(cookbookId)).toBe(2);
        expect(await store.countRecipes("another")).toBe(0);
        await store.clearDeletedRecipes(cookbookId, later);
        expect(await store.countRecipes(cookbookId)).toBe(1);
      });

      it("does not let a caller change what is stored by changing its copy", async () => {
        const { cookbookId, person } = await addHost();
        const recipe = newRecipe(cookbookId, person.id);
        await store.addRecipes([recipe]);
        const copy = await store.findRecipe(cookbookId, recipe.id);
        copy!.content.ingredients.push("a mistake");
        expect(await store.findRecipe(cookbookId, recipe.id)).toEqual(recipe);
      });
    });

    describe("scans (BOOK-6, SHR-3)", () => {
      const beforeAll = new Date(0);

      async function addWithScans(count: number) {
        const { cookbookId, person } = await addHost();
        const recipe = newRecipe(cookbookId, person.id);
        await store.addRecipes([recipe]);
        for (let i = 0; i < count; i += 1) {
          const scan: Scan = {
            id: randomUUID(),
            type: i === 0 ? "application/pdf" : "image/jpeg",
            addedAt: new Date(now.getTime() + i),
            hash: `hash ${i}`,
          };
          await store.addScan(scan);
          expect(await store.attachScan(cookbookId, recipe.id, scan.id)).toBe(
            true,
          );
          recipe.scans.push(scan);
        }
        return { cookbookId, person, recipe, scans: recipe.scans };
      }

      it("keeps them in order with their recipe, also when it is deleted", async () => {
        const { cookbookId, person, recipe } = await addWithScans(3);
        const plain = newRecipe(cookbookId, person.id);
        await store.addRecipes([plain]);
        expect(await store.findRecipe(cookbookId, recipe.id)).toEqual(recipe);
        const all = await store.listRecipes(cookbookId);
        expect(all).toHaveLength(2);
        expect(all).toEqual(expect.arrayContaining([recipe, plain]));
        await store.updateRecipe(edit(recipe));
        await store.deleteRecipe(cookbookId, recipe.id, now);
        const [deleted] = await store.listDeletedRecipes(cookbookId);
        expect(deleted!.scans).toEqual(recipe.scans);
      });

      it("adds and removes them only through a recipe that is there", async () => {
        const { cookbookId, recipe, scans } = await addWithScans(2);
        const [first, second] = [scans[0]!, scans[1]!];
        const spare: Scan = { ...first, id: randomUUID() };
        await store.addScan(spare);
        expect(await store.attachScan("other", recipe.id, spare.id)).toBe(
          false,
        );
        expect(await store.attachScan(cookbookId, "other", spare.id)).toBe(
          false,
        );
        expect(await store.detachScan("other", recipe.id, first.id)).toBe(
          false,
        );
        expect(await store.detachScan(cookbookId, recipe.id, spare.id)).toBe(
          false,
        );
        expect(await store.detachScan(cookbookId, recipe.id, first.id)).toBe(
          true,
        );
        expect((await store.findRecipe(cookbookId, recipe.id))!.scans).toEqual([
          second,
        ]);
        await store.deleteRecipe(cookbookId, recipe.id, now);
        expect(await store.attachScan(cookbookId, recipe.id, spare.id)).toBe(
          false,
        );
        expect(await store.detachScan(cookbookId, recipe.id, second.id)).toBe(
          false,
        );
      });

      it("discards a scan once no recipe has it, copies included", async () => {
        const { cookbookId, person, recipe, scans } = await addWithScans(1);
        const copy = { ...newRecipe(cookbookId, person.id), scans };
        await store.addRecipes([copy]);
        const id = scans[0]!.id;

        await store.detachScan(cookbookId, recipe.id, id);
        expect(await store.discardUnusedScans(later)).toEqual([]);
        await store.deleteRecipe(cookbookId, copy.id, now);
        expect(await store.discardUnusedScans(later)).toEqual([]);
        await store.clearDeletedRecipes(cookbookId, later);
        expect(await store.discardUnusedScans(beforeAll)).toEqual([]);
        expect(await store.discardUnusedScans(later)).toEqual([id]);

        // No recipe can get it back, whose file may be gone.
        await expect(
          store.addRecipes([{ ...copy, id: randomUUID() }]),
        ).rejects.toThrow();
        await expect(
          store.attachScan(cookbookId, recipe.id, id),
        ).rejects.toThrow();
        expect(await store.countRecipes(cookbookId)).toBe(1);

        // Named again until its file is gone
        expect(await store.discardUnusedScans(later)).toEqual([id]);
        await store.forgetDiscardedScans([id]);
        await store.forgetDiscardedScans([]);
        expect(await store.discardUnusedScans(later)).toEqual([]);
      });

      it("discards the scans of a family and an account that are removed", async () => {
        const host = await addHost();
        const { family, cookbook } = await addFamily(host);
        const other = await addPerson(host);
        const ids: string[] = [];
        for (const cookbookId of [cookbook.id, other.cookbookId]) {
          const scan: Scan = {
            id: randomUUID(),
            type: "image/jpeg",
            addedAt: now,
            hash: "",
          };
          await store.addScan(scan);
          const recipe = newRecipe(cookbookId, host.person.id);
          await store.addRecipes([{ ...recipe, scans: [scan] }]);
          ids.push(scan.id);
        }
        await store.removeFamily(family.id);
        await store.removePerson(other.person.id);
        const discarded = await store.discardUnusedScans(later);
        expect(discarded.sort()).toEqual(ids.sort());
      });

      it("keeps the photo of a dish as long as a recipe has it (BOOK-11)", async () => {
        const { cookbookId, person, recipe } = await addWithScans(0);
        const addFile = async () => {
          const id = randomUUID();
          await store.addScan({
            id,
            type: "image/jpeg",
            addedAt: now,
            hash: "",
          });
          return id;
        };
        const photo = { id: await addFile(), smallId: await addFile() };
        const set = store.setPhoto.bind(store);
        expect(await set("other", recipe.id, photo)).toBe(false);
        expect(await set(cookbookId, "other", photo)).toBe(false);
        expect(await set(cookbookId, recipe.id, photo)).toBe(true);
        const stored = { ...recipe, photo };
        expect(await store.findRecipe(cookbookId, recipe.id)).toEqual(stored);
        await store.updateRecipe(edit(recipe));

        // A copy has the same files.
        const copy = { ...newRecipe(cookbookId, person.id), photo };
        await store.addRecipes([copy]);
        expect(await set(cookbookId, recipe.id, null)).toBe(true);
        expect(
          (await store.findRecipe(cookbookId, recipe.id))!.photo,
        ).toBeNull();
        expect(await store.findRecipe(cookbookId, copy.id)).toEqual(copy);
        await store.deleteRecipe(cookbookId, copy.id, now);
        expect(await set(cookbookId, copy.id, null)).toBe(false);
        expect(await store.discardUnusedScans(later)).toEqual([]);

        await store.clearDeletedRecipes(cookbookId, later);
        const discarded = await store.discardUnusedScans(later);
        expect(discarded.sort()).toEqual([photo.id, photo.smallId].sort());
        await expect(set(cookbookId, recipe.id, photo)).rejects.toThrow();
        await expect(
          store.addRecipes([{ ...copy, id: randomUUID() }]),
        ).rejects.toThrow();
      });

      it("never loses the scans of a recipe that is copied meanwhile", async () => {
        const { cookbookId, person, recipe, scans } = await addWithScans(1);
        await store.detachScan(cookbookId, recipe.id, scans[0]!.id);
        const copy = { ...newRecipe(cookbookId, person.id), scans };
        const [added, discarded] = await Promise.allSettled([
          store.addRecipes([copy]),
          store.discardUnusedScans(later),
        ]);
        const ids = discarded.status === "fulfilled" ? discarded.value : [];
        expect(ids.length > 0).toBe(added.status === "rejected");
      });
    });

    describe("imports (IMP-7)", () => {
      async function addImport(cookbookId: string, addedBy: string, count = 2) {
        const found: Import = {
          id: randomUUID(),
          cookbookId,
          addedBy,
          addedAt: now,
          pages: [],
          progress: { kind: "adding" },
          version: 1,
        };
        const { pages, ...added } = found;
        await store.addImport(added);
        for (let i = 0; i < count; i += 1) {
          const page = await addPage();
          expect(await store.setImportPage(found.id, i, page.id)).toBe(true);
          pages.push(page);
        }
        return found;
      }

      async function addPage(): Promise<Scan> {
        const id = randomUUID();
        const scan: Scan = { id, type: "image/jpeg", addedAt: now, hash: id };
        await store.addScan(scan);
        return scan;
      }

      const read = (recipe: Recipe): ImportProgress => ({
        kind: "read",
        recipes: [
          {
            id: recipe.id,
            content: recipe.content,
            scanIds: [],
            isSaved: true,
          },
        ],
        unreadable: [{ scanId: "a-scan", problem: "too-dark" }],
      });

      it("keeps the pages in order, and one can be replaced", async () => {
        const { cookbookId, person } = await addHost();
        const found = await addImport(cookbookId, person.id, 3);
        expect(await store.findImport(found.id)).toEqual(found);
        expect(await store.listImports(person.id)).toEqual([found]);
        expect(await store.listImports("another")).toEqual([]);
        expect(await store.findImport("unknown")).toBeNull();

        const other = await addPage();
        await store.setImportPage(found.id, 1, other.id);
        const { pages } = (await store.findImport(found.id))!;
        expect(pages).toEqual([found.pages[0], other, found.pages[2]]);
        expect(await store.setImportPage("unknown", 0, other.id)).toBe(false);
      });

      it("saves a recipe together with the change, or neither", async () => {
        const { cookbookId, person } = await addHost();
        const found = await addImport(cookbookId, person.id);
        const recipe = {
          ...newRecipe(cookbookId, person.id),
          scans: [found.pages[0]!],
        };
        const changed = {
          ...found,
          pages: found.pages.slice(0, 1),
          progress: read(recipe),
        };
        const old = { ...changed, version: 7 };
        expect(await store.changeImport(old, recipe)).toBe(false);
        expect(await store.findRecipe(cookbookId, recipe.id)).toBeNull();
        expect(await store.findImport(found.id)).toEqual(found);

        const isChanged = await Promise.all([
          store.changeImport(changed, recipe),
          store.changeImport(changed),
        ]);
        expect(isChanged.filter(Boolean)).toHaveLength(1);
        const after = await store.findImport(found.id);
        expect(after).toEqual({ ...changed, version: 2 });

        const second = { ...recipe, id: randomUUID() };
        expect(await store.changeImport(after!, second)).toBe(true);
        expect(await store.findRecipe(cookbookId, second.id)).toEqual(second);
        // Its id is taken, so that the import stays as it was too.
        const last = (await store.findImport(found.id))!;
        await expect(store.changeImport(last, second)).rejects.toThrow();
        expect(await store.findImport(found.id)).toEqual(last);
      });

      it("keeps the scans of an import until it is removed", async () => {
        const { cookbookId, person } = await addHost();
        const found = await addImport(cookbookId, person.id);
        const [first, second] = found.pages;
        expect(await store.discardUnusedScans(later)).toEqual([]);
        await store.changeImport({ ...found, pages: [first!] });
        expect(await store.discardUnusedScans(later)).toEqual([second!.id]);
        await store.forgetDiscardedScans([second!.id]);
        await store.removeImport(found.id);
        expect(await store.findImport(found.id)).toBeNull();
        expect(await store.discardUnusedScans(later)).toEqual([first!.id]);
        expect(await store.changeImport(found)).toBe(false);
      });

      it("goes with its person, their family and the cookbook", async () => {
        const host = await addHost();
        const { family, cookbook } = await addFamily(host);
        const member = await addPerson(host, family.id);
        const own = await addImport(member.cookbookId, member.person.id);
        const shared = await addImport(cookbook.id, member.person.id);
        const hosts = await addImport(cookbook.id, host.person.id);

        await store.removeFamilyMember(family.id, member.person.id);
        expect(await store.findImport(shared.id)).toBeNull();
        expect(await store.findImport(own.id)).toEqual(own);
        await store.removePerson(member.person.id);
        expect(await store.findImport(own.id)).toBeNull();
        expect(await store.findImport(hosts.id)).toEqual(hosts);
        await store.removeFamily(family.id);
        expect(await store.findImport(hosts.id)).toBeNull();
      });
    });

    describe("share links (SHR-5 to SHR-7)", () => {
      async function addShared() {
        const { cookbookId, person } = await addHost();
        const recipe = newRecipe(cookbookId, person.id);
        await store.addRecipes([recipe]);
        const link = (recipeId: string | null) => ({
          secret: randomUUID(),
          cookbookId,
          recipeId,
          showsScans: false,
          createdBy: person.id,
          createdAt: now,
        });
        return { cookbookId, recipe, link };
      }

      it("keeps one link for each recipe and cookbook", async () => {
        const { cookbookId, recipe, link } = await addShared();
        const [one, whole] = [link(recipe.id), link(null)];
        expect(await store.addShareLink(one)).toEqual(one);
        expect(await store.addShareLink(whole)).toEqual(whole);
        expect(await store.addShareLink(link(recipe.id))).toEqual(one);
        expect(await store.addShareLink(link(null))).toEqual(whole);
        expect(await store.findShareLink(one.secret)).toEqual(one);
        expect(await store.findShareLink("unknown")).toBeNull();
        const links = await store.listShareLinks(cookbookId);
        expect(links).toHaveLength(2);
        expect(links).toEqual(expect.arrayContaining([one, whole]));
        expect(await store.listShareLinks("another")).toEqual([]);
      });

      it("gives two people who share at once the same link", async () => {
        const { recipe, link } = await addShared();
        const [a, b] = await Promise.all([
          store.addShareLink(link(recipe.id)),
          store.addShareLink(link(recipe.id)),
        ]);
        expect(a).toEqual(b);
      });

      it("shows scans only through the link that is meant (SHR-8)", async () => {
        const { cookbookId, recipe, link } = await addShared();
        const [one, whole] = [link(recipe.id), link(null)];
        await store.addShareLink(one);
        await store.addShareLink(whole);
        const show = store.setLinkShowsScans.bind(store);
        expect(await show("another", recipe.id, true)).toBe(false);
        expect(await show(cookbookId, cookbookId, true)).toBe(false);
        expect(await show(cookbookId, recipe.id, true)).toBe(true);
        expect(await store.findShareLink(one.secret)).toEqual({
          ...one,
          showsScans: true,
        });
        expect(await store.findShareLink(whole.secret)).toEqual(whole);
        expect(await show(cookbookId, recipe.id, false)).toBe(true);
        expect(await store.findShareLink(one.secret)).toEqual(one);
      });

      it("removes only the link that is meant", async () => {
        const { cookbookId, recipe, link } = await addShared();
        const [one, whole] = [link(recipe.id), link(null)];
        await store.addShareLink(one);
        await store.addShareLink(whole);
        await store.removeShareLink("another", recipe.id);
        await store.removeShareLink(cookbookId, "another");
        await store.removeShareLink(cookbookId, cookbookId);
        expect(await store.listShareLinks(cookbookId)).toHaveLength(2);
        await store.removeShareLink(cookbookId, recipe.id);
        expect(await store.listShareLinks(cookbookId)).toEqual([whole]);
        await store.removeShareLink(cookbookId, null);
        expect(await store.findShareLink(whole.secret)).toBeNull();
      });

      it("removes a link with its recipe, once that is gone for good", async () => {
        const { cookbookId, recipe, link } = await addShared();
        const [one, whole] = [link(recipe.id), link(null)];
        await store.addShareLink(one);
        await store.addShareLink(whole);
        await store.deleteRecipe(cookbookId, recipe.id, now);
        expect(await store.findShareLink(one.secret)).toEqual(one);
        await store.clearDeletedRecipes(cookbookId, later);
        expect(await store.listShareLinks(cookbookId)).toEqual([whole]);
      });
    });

    describe("counters and cleaning up", () => {
      it("counts until the count expires, then starts again (ACC-3)", async () => {
        expect(await store.readCount("a", now)).toBe(0);
        expect(await store.countUp("a", now, later)).toBe(1);
        expect(await store.countUp("a", now, muchLater)).toBe(2);
        expect(await store.readCount("a", now)).toBe(2);
        expect(await store.readCount("b", now)).toBe(0);
        // The second call did not extend it.
        expect(await store.readCount("a", later)).toBe(0);
        expect(await store.countUp("a", later, muchLater)).toBe(1);
        expect(await store.readCount("a", later)).toBe(1);
      });

      it("misses nothing when many arrive together (ACC-3)", async () => {
        const counts = await Promise.all(
          Array.from({ length: 20 }, () => store.countUp("a", now, later)),
        );
        expect(Math.max(...counts)).toBe(20);
        expect(new Set(counts).size).toBe(20);
      });

      it("can be reset", async () => {
        await store.countUp("a", now, later);
        await store.resetCount("a");
        expect(await store.readCount("a", now)).toBe(0);
      });

      it("clears what has expired and nothing else", async () => {
        const host = await addHost();
        const session = sessionOf(host.person.id);
        const lasting = { ...sessionOf(host.person.id), expiresAt: muchLater };
        const reset = token(host.person.id);
        const invitation = await invite(host.person.id);
        await store.addSession(session);
        await store.addSession(lasting);
        await store.addPasswordReset(reset);
        await store.countUp("a", now, later);

        await store.clearExpired(later);

        // Asking as of an earlier time shows whether they are really gone.
        expect(await findPersonBySession(session.tokenHash, now)).toBeNull();
        expect(await store.findPasswordReset(reset.tokenHash, now)).toBeNull();
        expect(
          await store.findInvitation(invitation.tokenHash, now),
        ).toBeNull();
        expect(await store.readCount("a", now)).toBe(0);
        expect(await findPersonBySession(lasting.tokenHash, now)).toEqual(
          host.person,
        );
      });
    });
  });
}

function newAccount(
  person: { email?: string; isHost?: boolean } = {},
): NewAccount {
  const id = randomUUID();
  return {
    person: {
      id,
      name: "Test Person",
      email: `${id}@example.com`,
      isHost: false,
      createdAt: now,
      ...person,
    },
    passwordHash: `hash for ${id}`,
    cookbookId: randomUUID(),
    cookbookName: "Test cookbook",
  };
}

function newRecipe(cookbookId: string, addedBy: string): Recipe {
  return {
    id: randomUUID(),
    cookbookId,
    content: recipeContentSchema.parse({ title: "Test recipe" }),
    addedBy,
    addedAt: now,
    changedBy: addedBy,
    changedAt: now,
    version: 1,
    deletedAt: null,
    copiedFrom: null,
    scans: [],
    photo: null,
  };
}

function edit(recipe: Recipe): RecipeEdit {
  const { cookbookId, id, content, changedBy, changedAt, version } = recipe;
  return { cookbookId, id, content, changedBy, changedAt, version };
}

function sessionOf(personId: string): StoredSession {
  return { ...token(personId), endsAt: muchLater };
}

function token(personId: string) {
  return { tokenHash: randomUUID(), personId, expiresAt: later };
}
