import { randomUUID } from "node:crypto";
import { z } from "zod";
import { requireFamily, requireSignedIn } from "../access";
import type { OneTimeLink } from "../accounts/accounts";
import type { Person } from "../accounts/person";
import { hashSecret, looksLikeSecret, newSecret } from "../accounts/secrets";
import { AppError } from "../errors";
import { parse } from "../parse";
import type { DataStore, FamilyMember } from "../ports/data-store";
import type { Family, FamilyRole } from "./family";

const INVITATION_MS = 7 * 24 * 60 * 60_000;

/** The most families one person can own when starting another (FAM-7). */
const MAX_OWNED = 20;

const nameSchema = z
  .string()
  .trim()
  .min(1, "Please give the family a name.")
  .max(100, "Please use a shorter name.")
  .regex(/^\P{Cc}*$/u, "Please use only ordinary characters in the name.");

/** A family as someone in it sees it. */
export interface OpenFamily {
  family: Family;
  cookbookId: string;
  /** What the person looking is in it. */
  role: FamilyRole;
  /** Sorted by name. */
  members: FamilyMember[];
}

/** Starting, joining and managing families. */
export class Families {
  /** @param now - can be replaced in tests */
  constructor(
    private readonly store: DataStore,
    private readonly now: () => Date = () => new Date(),
  ) {}

  /**
   * Starts a family with a cookbook of the same name (FAM-1).
   *
   * Only starting one is limited, so nobody has to refuse becoming an owner.
   * Someone who starts several at the same moment can end up over the limit.
   *
   * @returns its id
   * @throws AppError of the kind `limit-reached` if they own enough (FAM-7)
   */
  async start(actor: Person | null, familyName: string): Promise<string> {
    const person = requireSignedIn(actor);
    const name = parse(nameSchema, familyName);
    const families = await this.store.listFamiliesOf(person.id);
    if (families.filter(({ role }) => role === "owner").length >= MAX_OWNED) {
      throw new AppError(
        "limit-reached",
        `You cannot start another family, because you own ${MAX_OWNED} or more. Delete one you no longer need, or make someone else its owner and leave.`,
      );
    }
    const id = randomUUID();
    const family = { id, name, createdAt: this.now() };
    const cookbook = { id: randomUUID(), name };
    await this.store.createFamily(family, cookbook, person.id);
    return id;
  }

  /** @throws AppError if the person is not in this family */
  async open(actor: Person | null, familyId: string): Promise<OpenFamily> {
    const role = await requireFamily(this.store, actor, familyId);
    const [family, cookbook, members] = await Promise.all([
      this.store.findFamily(familyId),
      this.store.findCookbookOf({ kind: "family", familyId }),
      this.store.listFamilyMembers(familyId),
    ]);
    if (!family || !cookbook) throw noSuchFamily();
    members.sort((a, b) => a.person.name.localeCompare(b.person.name));
    return { family, cookbookId: cookbook.id, role, members };
  }

  /** Makes a link that lets one person join (FAM-2). Owners only. */
  async invite(actor: Person | null, familyId: string): Promise<OneTimeLink> {
    const person = requireSignedIn(actor);
    await requireFamily(this.store, person, familyId, "owner");
    const secret = newSecret();
    const expiresAt = new Date(this.now().getTime() + INVITATION_MS);
    await this.store.addInvitation({
      tokenHash: hashSecret(secret),
      familyId,
      createdBy: person.id,
      expiresAt,
    });
    return { secret, expiresAt };
  }

  /**
   * Finds what an invitation is for. Whoever holds the link may know.
   *
   * @returns `null` if it was used or has expired. The family is `null` when
   * the invitation is for the site alone.
   */
  async findInvitation(
    secret: string,
  ): Promise<{ family: Family | null } | null> {
    if (!looksLikeSecret(secret)) return null;
    const hash = hashSecret(secret);
    const invitation = await this.store.findInvitation(hash, this.now());
    if (!invitation) return null;
    if (invitation.familyId === null) return { family: null };
    const family = await this.store.findFamily(invitation.familyId);
    return family && { family };
  }

  /** Uses an invitation to join, for someone with an account (FAM-2). */
  async join(actor: Person | null, secret: string): Promise<void> {
    const person = requireSignedIn(actor);
    const outcome = await this.store.joinFamily(
      person.id,
      hashSecret(secret),
      this.now(),
    );
    if (outcome === "already-member") {
      throw new AppError(
        "invalid-input",
        "You are in this family already. The invitation still works for someone else.",
      );
    }
    if (outcome === "invalid-invitation") {
      throw new AppError(
        "not-found",
        "This invitation was used already or has expired. Please ask for a new one.",
      );
    }
  }

  /** Makes someone an owner, or no longer one (FAM-5). Owners only. */
  async setRole(
    actor: Person | null,
    familyId: string,
    change: { personId: string; role: FamilyRole },
  ): Promise<void> {
    await requireFamily(this.store, actor, familyId, "owner");
    const { personId, role } = change;
    explain(await this.store.setFamilyRole(familyId, personId, role));
  }

  /** Ends someone's access at once (FAM-4). Owners only. */
  async removeMember(
    actor: Person | null,
    familyId: string,
    personId: string,
  ): Promise<void> {
    await requireFamily(this.store, actor, familyId, "owner");
    explain(await this.store.removeFamilyMember(familyId, personId));
  }

  /** Leaves a family. The person's recipes stay in its cookbook (FAM-4). */
  async leave(actor: Person | null, familyId: string): Promise<void> {
    const person = requireSignedIn(actor);
    await requireFamily(this.store, person, familyId);
    explain(await this.store.removeFamilyMember(familyId, person.id));
  }

  /**
   * Deletes a family with its cookbook, for good (FAM-6). Owners only.
   *
   * @param typedName - the family's name, to be sure it is the right one
   */
  async delete(
    actor: Person | null,
    familyId: string,
    typedName: string,
  ): Promise<void> {
    await requireFamily(this.store, actor, familyId, "owner");
    const family = await this.store.findFamily(familyId);
    if (!family) throw noSuchFamily();
    if (typedName.trim() !== family.name) {
      throw new AppError(
        "invalid-input",
        "That is not the family's name, so nothing was deleted.",
      );
    }
    await this.store.removeFamily(familyId);
  }
}

function explain(outcome: "changed" | "removed" | "missing" | "last-owner") {
  if (outcome === "missing") {
    throw new AppError("not-found", "This person is no longer in the family.");
  }
  if (outcome === "last-owner") {
    throw new AppError(
      "invalid-input",
      "A family always needs an owner. Make someone else an owner first, or delete the family.",
    );
  }
}

function noSuchFamily(): AppError {
  return new AppError("not-found", "This family is not here.");
}
