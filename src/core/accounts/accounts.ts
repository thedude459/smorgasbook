import { randomUUID } from "node:crypto";
import { z } from "zod";
import { requireHost, requireSignedIn } from "../access";
import { AppError } from "../errors";
import { parse } from "../parse";
import type { DataStore, NewAccount } from "../ports/data-store";
import { countAttempt, forgetAttempts } from "./attempts";
import {
  backupCodesOf,
  findCodeStep,
  looksLikeAuthenticatorKey,
} from "./authenticator";
import {
  hashPassword,
  newPasswordSchema,
  verifyPassword,
  type PasswordCost,
} from "./password";
import type { Person } from "./person";
import { hashBackupCode, spendCode } from "./second-step";
import {
  hashSecret,
  isSameSecret,
  looksLikeSecret,
  newSecret,
} from "./secrets";

const DAY_MS = 24 * 60 * 60_000;
/** A session ends after this long, or sooner if nobody uses it. */
const SESSION_DAYS = 90;
const UNUSED_SESSION_DAYS = 30;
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

/** What someone fills in to sign in. */
export interface SignInForm {
  email: string;
  password: string;
  /** The second step, or empty for someone who has none (ACC-10). */
  code?: string;
}

/** Where a request comes from, or `null` if that cannot be trusted. */
export type VisitorAddress = string | null;

/** Proof of being signed in, to be kept by the person's browser. */
export interface Session {
  secret: string;
  /** The latest it can end. It ends sooner if it is not used. */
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
    // First, or this would tell strangers whether they guessed the code, which
    // the host can also sign in with (ACC-10).
    if (!(await this.needsSetUp())) throw setUpAlready();
    await countAttempt(this.store, "setup", "code", this.now());
    if (!isSameSecret(code.trim(), setupCode)) {
      throw new AppError("invalid-input", "That setup code is not right.");
    }
    const account = await this.newAccount(form, true);
    if (!(await this.store.createHost(account))) throw setUpAlready();
    return this.startSession(account.person.id);
  }

  /** @returns whether an invitation can still be used (ACC-1) */
  async isInvitationOpen(secret: string): Promise<boolean> {
    if (!looksLikeSecret(secret)) return false;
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
   * @returns `needs-code` if the password is right, but the person also has to
   * type a code (ACC-10)
   * @throws AppError that does not say whether the address has an account
   */
  async signIn(
    { email, password, code = "" }: SignInForm,
    address: VisitorAddress,
  ): Promise<Session | "needs-code"> {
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
    if (await this.store.findSecondStep(found.personId)) {
      if (code.trim() === "") return "needs-code";
      await this.spendCode(found.personId, code);
    }
    await forgetAttempts(this.store, "email", normalEmail);
    await this.store.clearExpired(this.now());
    return this.startSession(found.personId);
  }

  /**
   * Finds out who is signed in, and notes that the session is still used.
   *
   * @returns `null` if the session is not valid
   */
  async findPerson(sessionSecret: string): Promise<Person | null> {
    const hash = hashSecret(sessionSecret);
    const found = await this.store.findSession(hash, this.now());
    if (!found) return null;
    const { expiresAt, endsAt } = found.session;
    const extended = this.unusedUntil(endsAt);
    // At most once a day, so that a visit rarely has to write anything.
    if (Math.abs(+extended - +expiresAt) >= DAY_MS) {
      await this.store.extendSession(hash, extended);
    }
    return found.person;
  }

  /** Ends one session. The person's other devices stay signed in. */
  async signOut(sessionSecret: string): Promise<void> {
    await this.store.removeSession(hashSecret(sessionSecret));
  }

  /** Signs out all the person's devices but this one, such as a lost phone. */
  async signOutOthers(
    actor: Person | null,
    sessionSecret: string,
  ): Promise<void> {
    const person = requireSignedIn(actor);
    const hash = hashSecret(sessionSecret);
    await this.store.removeOtherSessions(person.id, hash);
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

  /**
   * Asks for a code at every sign-in from now on, and signs out the host's
   * other devices (ACC-10). Host only, because nobody could help them back in.
   *
   * @param setUp - with the `key` that is in the app now, and a `code` from it
   * @param sessionSecret - of the device to keep
   */
  async turnOnSecondStep(
    actor: Person | null,
    setUp: { password: string; key: string; code: string },
    sessionSecret: string,
  ): Promise<void> {
    const host = requireHost(actor);
    const { password, key, code } = setUp;
    await this.checkPassword(host, password);
    const step = looksLikeAuthenticatorKey(key)
      ? findCodeStep(key, code.replace(/\s/g, ""), this.now())
      : null;
    if (step === null) {
      throw new AppError(
        "invalid-input",
        "That code does not match. Check that your phone shows the right time, and type the newest code.",
      );
    }
    const isAdded = await this.store.addSecondStep({
      personId: host.id,
      key,
      lastStep: step,
      backupCodeHashes: backupCodesOf(key).map(hashBackupCode),
    });
    if (!isAdded) {
      throw new AppError("invalid-input", "This is turned on already.");
    }
    await this.signOutOthers(host, sessionSecret);
  }

  /** Asks for the password alone again. Takes a code one last time. */
  async turnOffSecondStep(
    actor: Person | null,
    { password, code }: { password: string; code: string },
  ): Promise<void> {
    const host = requireHost(actor);
    await this.checkPassword(host, password);
    await this.spendCode(host.id, code);
    await this.store.removeSecondStep(host.id);
  }

  /** @returns how many backup codes are left, or `null` if it is off */
  async countBackupCodes(actor: Person | null): Promise<number | null> {
    const secondStep = await this.store.findSecondStep(requireHost(actor).id);
    return secondStep?.backupCodesLeft ?? null;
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
   * because whoever holds the link can open that person's cookbook. For the
   * same reason it takes the host's password, not only their unlocked phone.
   */
  async createResetLink(
    actor: Person | null,
    personId: string,
    hostPassword: string,
  ): Promise<OneTimeLink> {
    await this.checkPassword(requireHost(actor), hostPassword);
    if (!(await this.store.findPerson(personId))) throw noSuchPerson();
    return this.addReset(personId);
  }

  /** @returns whether a reset link can still be used (ACC-4) */
  async isResetOpen(secret: string): Promise<boolean> {
    if (!looksLikeSecret(secret)) return false;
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
    const reset = looksLikeSecret(secret)
      ? await this.store.findPasswordReset(hash, this.now())
      : null;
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

  /**
   * Removes someone's account and personal cookbook (ACC-6). Host only, with
   * their password.
   */
  async removeAccount(
    actor: Person | null,
    personId: string,
    hostPassword: string,
  ): Promise<void> {
    await this.checkPassword(requireHost(actor), hostPassword);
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

  /** Asks again for the password before something a thief must not do. */
  private async checkPassword(person: Person, password: string) {
    await countAttempt(this.store, "email", person.email, this.now());
    const found = await this.store.findCredentials(person.email);
    const stored = found?.passwordHash ?? null;
    if (!(await this.isRight(password, stored))) {
      throw new AppError("invalid-input", "Your password is not right.");
    }
    await forgetAttempts(this.store, "email", person.email);
  }

  private spendCode(personId: string, code: string): Promise<void> {
    const { setupCode } = this.options;
    const rules = { setupCode, now: this.now() };
    return spendCode(this.store, { personId, code }, rules);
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
    const endsAt = this.inDays(SESSION_DAYS);
    await this.store.addSession({
      tokenHash: hashSecret(secret),
      personId,
      expiresAt: this.unusedUntil(endsAt),
      endsAt,
    });
    return { secret, expiresAt: endsAt };
  }

  /** When a session used now would expire if it is never used again. */
  private unusedUntil(endsAt: Date): Date {
    return new Date(Math.min(+this.inDays(UNUSED_SESSION_DAYS), +endsAt));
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

function setUpAlready(): AppError {
  return new AppError("not-found", "This site has been set up already.");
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
