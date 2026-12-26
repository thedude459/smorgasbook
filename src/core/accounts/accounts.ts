import { randomUUID } from "node:crypto";
import { z } from "zod";
import { requireHost, requireSignedIn } from "../access";
import { AppError } from "../errors";
import type { DataStore, NewAccount } from "../ports/data-store";
import { countAttempt, forgetAttempts } from "./attempts";
import {
  hashPassword,
  newPasswordSchema,
  verifyPassword,
  type PasswordCost,
} from "./password";
import type { Person } from "./person";
import { hashSecret, isSameSecret, newSecret } from "./secrets";

const DAY_MS = 24 * 60 * 60_000;
const SESSION_DAYS = 90;
const INVITATION_DAYS = 7;
const RESET_DAYS = 1;

const nameSchema = z
  .string()
  .trim()
  .min(1, "Please fill in your name.")
  .max(100, "Please use a shorter name.")
  .regex(/^\P{Cc}*$/u, "Please use only ordinary characters in your name.");

const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(254, "That email address is too long.")
  .pipe(z.email("Please check the email address."));

const newAccountSchema = z.object({
  name: nameSchema,
  email: emailSchema,
  password: newPasswordSchema,
});

/** What someone fills in to create their account. */
export type NewAccountForm = z.input<typeof newAccountSchema>;

/** Where a request comes from, or `null` if that cannot be trusted. */
export type VisitorAddress = string | null;

/** Proof of being signed in, to be kept by the person's browser. */
export interface Session {
  secret: string;
  expiresAt: Date;
}

/** A one-time link, of which only the secret part is known here. */
export interface OneTimeLink {
  secret: string;
  expiresAt: Date;
}

/** Joining, signing in, and managing accounts. */
export class Accounts {
  /**
   * @param options - `setupCode` is `null` when the host has not set one, and
   * the others can be replaced in tests
   */
  constructor(
    private readonly store: DataStore,
    private readonly options: {
      setupCode: string | null;
      now?: () => Date;
      passwordCost?: PasswordCost;
    },
  ) {}

  /** Whether the host still has to create the first account (ACC-5). */
  async needsSetUp(): Promise<boolean> {
    return (await this.store.listPeople()).length === 0;
  }

  /**
   * Creates the host's account and signs them in (ACC-5).
   *
   * @throws AppError if the code is wrong, or it was done before
   */
  async setUp(code: string, form: NewAccountForm): Promise<Session> {
    const { setupCode } = this.options;
    if (setupCode === null) {
      throw new AppError(
        "invalid-input",
        "This site has no setup code yet. Add SETUP_CODE to its settings and start it again.",
      );
    }
    await countAttempt(this.store, "setup", "code", this.now());
    if (!isSameSecret(code.trim(), setupCode)) {
      throw new AppError("invalid-input", "That setup code is not right.");
    }
    const account = await this.newAccount(form, true);
    if (!(await this.store.createHost(account))) {
      throw new AppError("not-found", "This site has been set up already.");
    }
    return this.startSession(account.person.id);
  }

  /** @returns whether an invitation can still be used (ACC-1) */
  async isInvitationOpen(secret: string): Promise<boolean> {
    const hash = hashSecret(secret);
    return (await this.store.findInvitation(hash, this.now())) !== null;
  }

  /**
   * Uses an invitation to create an account, and signs the person in (ACC-1).
   *
   * @throws AppError if the invitation or what they filled in is not valid
   */
  async join(secret: string, form: NewAccountForm): Promise<Session> {
    if (!(await this.isInvitationOpen(secret))) throw invalidInvitation();
    const account = await this.newAccount(form, false);
    const outcome = await this.store.createAccount(
      account,
      hashSecret(secret),
      this.now(),
    );
    if (outcome === "invalid-invitation") throw invalidInvitation();
    if (outcome === "email-taken") {
      throw new AppError(
        "invalid-input",
        "There is already an account with this email address. Try signing in instead.",
      );
    }
    return this.startSession(account.person.id);
  }

  /**
   * Signs someone in (ACC-2), and slows down guessing (ACC-3).
   *
   * @throws AppError that does not say whether the address has an account
   */
  async signIn(
    email: string,
    password: string,
    address: VisitorAddress,
  ): Promise<Session> {
    const normalEmail = email.trim().toLowerCase().slice(0, 254);
    if (address !== null) {
      await countAttempt(this.store, "address", address, this.now());
    }
    await countAttempt(this.store, "email", normalEmail, this.now());
    const found = await this.store.findCredentials(normalEmail);
    const stored = found?.passwordHash ?? null;
    if (!(await this.isRight(password, stored)) || !found) {
      throw new AppError(
        "invalid-input",
        "That email address or password is not right.",
      );
    }
    await forgetAttempts(this.store, "email", normalEmail);
    await this.store.clearExpired(this.now());
    return this.startSession(found.personId);
  }

  /** @returns who is signed in, or `null` if the session is not valid */
  findPerson(sessionSecret: string): Promise<Person | null> {
    return this.store.findSessionPerson(hashSecret(sessionSecret), this.now());
  }

  /** Ends one session. The person's other devices stay signed in. */
  async signOut(sessionSecret: string): Promise<void> {
    await this.store.removeSession(hashSecret(sessionSecret));
  }

  /**
   * Changes a password and signs out every device, this one too (ACC-7). Sign
   * in with the new password to go on.
   */
  async changePassword(
    actor: Person | null,
    currentPassword: string,
    newPassword: string,
  ): Promise<void> {
    const person = requireSignedIn(actor);
    const password = parse(newPasswordSchema, newPassword);
    await this.checkPassword(person, currentPassword);
    const { secret } = await this.addReset(person.id);
    await this.resetPassword(secret, password);
  }

  /** Lists every account, for the host alone. Sorted by name. */
  async listPeople(actor: Person | null): Promise<Person[]> {
    requireHost(actor);
    const people = await this.store.listPeople();
    return people.sort((a, b) => a.name.localeCompare(b.name));
  }

  /** Makes a link that lets one person join the site (ACC-1). Host only. */
  async inviteToSite(actor: Person | null): Promise<OneTimeLink> {
    const host = requireHost(actor);
    const secret = newSecret();
    const expiresAt = this.inDays(INVITATION_DAYS);
    await this.store.addInvitation({
      tokenHash: hashSecret(secret),
      familyId: null,
      createdBy: host.id,
      expiresAt,
    });
    return { secret, expiresAt };
  }

  /**
   * Makes a link that lets someone choose a new password (ACC-4). Host only,
   * because whoever holds the link can open that person's cookbook.
   */
  async createResetLink(
    actor: Person | null,
    personId: string,
  ): Promise<OneTimeLink> {
    requireHost(actor);
    if (!(await this.store.findPerson(personId))) throw noSuchPerson();
    return this.addReset(personId);
  }

  /** @returns whether a reset link can still be used (ACC-4) */
  async isResetOpen(secret: string): Promise<boolean> {
    const hash = hashSecret(secret);
    return (await this.store.findPasswordReset(hash, this.now())) !== null;
  }

  /**
   * Uses a reset link to choose a new password, and signs the person out
   * everywhere (ACC-4). Sign in with the new password to go on.
   *
   * @returns whose password it is
   * @throws AppError if the link was used, replaced or has expired
   */
  async resetPassword(secret: string, newPassword: string): Promise<Person> {
    const password = parse(newPasswordSchema, newPassword);
    const hash = hashSecret(secret);
    const reset = await this.store.findPasswordReset(hash, this.now());
    const done =
      reset !== null &&
      (await this.store.resetPassword(
        hash,
        await hashPassword(password, this.options.passwordCost),
        this.now(),
      ));
    if (!done) {
      throw new AppError(
        "not-found",
        "This link was used already or has expired. Please ask for a new one.",
      );
    }
    const person = await this.store.findPerson(reset.personId);
    if (!person) throw noSuchPerson();
    await forgetAttempts(this.store, "email", person.email);
    return person;
  }

  /** Deletes the person's own account and personal cookbook (ACC-6). */
  async deleteOwnAccount(
    actor: Person | null,
    password: string,
  ): Promise<void> {
    const person = requireSignedIn(actor);
    await this.checkPassword(person, password);
    await this.remove(person);
  }

  /** Removes someone's account and personal cookbook (ACC-6). Host only. */
  async removeAccount(actor: Person | null, personId: string): Promise<void> {
    requireHost(actor);
    const person = await this.store.findPerson(personId);
    if (!person) throw noSuchPerson();
    await this.remove(person);
  }

  private async remove(person: Person): Promise<void> {
    if (person.isHost) {
      throw new AppError(
        "invalid-input",
        "The host's account cannot be deleted, because nobody else can manage the site.",
      );
    }
    const outcome = await this.store.removePerson(person.id);
    if (outcome === "last-owner") {
      throw new AppError(
        "invalid-input",
        "This person is the only owner of a family. Someone else has to become an owner first.",
      );
    }
    await forgetAttempts(this.store, "email", person.email);
  }

  /** Asks again for the password before something that cannot be undone. */
  private async checkPassword(person: Person, password: string) {
    await countAttempt(this.store, "email", person.email, this.now());
    const found = await this.store.findCredentials(person.email);
    const stored = found?.passwordHash ?? null;
    if (!(await this.isRight(password, stored))) {
      throw new AppError("invalid-input", "Your password is not right.");
    }
    await forgetAttempts(this.store, "email", person.email);
  }

  private async newAccount(
    form: NewAccountForm,
    isHost: boolean,
  ): Promise<NewAccount> {
    const { name, email, password } = parse(newAccountSchema, form);
    return {
      person: { id: randomUUID(), name, email, isHost, createdAt: this.now() },
      passwordHash: await hashPassword(password, this.options.passwordCost),
      cookbookId: randomUUID(),
      cookbookName: "My cookbook",
    };
  }

  private async addReset(personId: string): Promise<OneTimeLink> {
    const secret = newSecret();
    const expiresAt = this.inDays(RESET_DAYS);
    await this.store.addPasswordReset({
      tokenHash: hashSecret(secret),
      personId,
      expiresAt,
    });
    return { secret, expiresAt };
  }

  private async startSession(personId: string): Promise<Session> {
    const secret = newSecret();
    const expiresAt = this.inDays(SESSION_DAYS);
    await this.store.addSession({
      tokenHash: hashSecret(secret),
      personId,
      expiresAt,
    });
    return { secret, expiresAt };
  }

  private isRight(password: string, stored: string | null): Promise<boolean> {
    // No password is longer, so a huge one is only an attempt to waste time.
    const shortened = password.slice(0, 201);
    return verifyPassword(shortened, stored, this.options.passwordCost);
  }

  private now(): Date {
    return this.options.now?.() ?? new Date();
  }

  private inDays(days: number): Date {
    return new Date(this.now().getTime() + days * DAY_MS);
  }
}

/** Checks what someone filled in, and explains the first problem. */
function parse<T>(schema: z.ZodType<T, unknown>, value: unknown): T {
  const result = schema.safeParse(value);
  if (result.success) return result.data;
  throw new AppError(
    "invalid-input",
    result.error.issues[0]?.message ?? "Please check what you filled in.",
  );
}

function invalidInvitation(): AppError {
  return new AppError(
    "not-found",
    "This invitation was used already or has expired. Please ask for a new one.",
  );
}

function noSuchPerson(): AppError {
  return new AppError("not-found", "This person no longer has an account.");
}
