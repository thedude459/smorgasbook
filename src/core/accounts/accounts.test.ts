import { beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryDataStore } from "../../adapters/data/memory/memory-data-store";
import type { AppErrorKind } from "../errors";
import { Accounts, type NewAccountForm, type Session } from "./accounts";
import { backupCodesOf, codeAt } from "./authenticator";
import type { Person } from "./person";

const setupCode = "a-long-setup-code";
const password = "correct horse battery";
const hostForm: NewAccountForm = {
  name: "Test Host",
  email: "host@example.com",
  password,
};
const guestForm: NewAccountForm = {
  name: " Test Guest ",
  email: " Guest@Example.com ",
  password: "another long password",
};

const minute = 60_000;
const day = 24 * 60 * minute;

let clock: Date;
let store: MemoryDataStore;
let accounts: Accounts;

beforeEach(() => {
  clock = new Date("2026-03-01T12:00:00.000Z");
  store = new MemoryDataStore();
  accounts = new Accounts(store, {
    setupCode,
    now: () => clock,
    passwordCost: { N: 1024, r: 8, p: 1 },
  });
});

function pass(milliseconds: number): void {
  clock = new Date(clock.getTime() + milliseconds);
}

function failure(kind: AppErrorKind, message?: RegExp) {
  return expect.objectContaining({
    name: "AppError",
    kind,
    ...(message && { message: expect.stringMatching(message) }),
  });
}

/** Signs in someone who needs no code. */
async function signIn(
  email: string,
  password: string,
  address: string | null,
): Promise<Session> {
  const session = await accounts.signIn({ email, password }, address);
  if (session === "needs-code") throw new Error("A code is needed");
  return session;
}

async function addHost(): Promise<Person> {
  const { secret } = await accounts.setUp(setupCode, hostForm);
  return (await accounts.findPerson(secret))!;
}

async function addGuest(host: Person): Promise<Person> {
  const invitation = await accounts.inviteToSite(host);
  const { secret } = await accounts.join(invitation.secret, guestForm);
  return (await accounts.findPerson(secret))!;
}

describe("setting up the site (ACC-5)", () => {
  it("creates the host once, with the right code", async () => {
    expect(await accounts.needsSetUp()).toBe(true);
    const host = await addHost();
    expect(host).toMatchObject({ name: "Test Host", isHost: true });
    expect(await accounts.needsSetUp()).toBe(false);
    await expect(accounts.setUp(setupCode, guestForm)).rejects.toEqual(
      failure("not-found", /set up already/),
    );
  });

  it("does not say whether a code is right once it is done (ACC-10)", async () => {
    await addHost();
    for (let i = 0; i < 11; i++) {
      await expect(accounts.setUp("wrong", guestForm)).rejects.toEqual(
        failure("not-found", /set up already/),
      );
    }
  });

  it("refuses a wrong code, and stops guessing after 10 tries", async () => {
    for (let i = 0; i < 10; i++) {
      await expect(accounts.setUp("wrong", hostForm)).rejects.toEqual(
        failure("invalid-input", /setup code/),
      );
    }
    await expect(accounts.setUp(setupCode, hostForm)).rejects.toEqual(
      failure("limit-reached"),
    );
    pass(15 * minute);
    await addHost();
  });

  it("names the setting when there is no code (HOST-6)", async () => {
    accounts = new Accounts(store, { setupCode: null });
    await expect(accounts.setUp("", hostForm)).rejects.toEqual(
      failure("invalid-input", /SETUP_CODE/),
    );
  });
});

it("refuses links that cannot be one without asking the database", async () => {
  const findInvitation = vi.spyOn(store, "findInvitation");
  const findPasswordReset = vi.spyOn(store, "findPasswordReset");
  const cutOff = "x".repeat(42);
  expect(await accounts.isInvitationOpen(cutOff)).toBe(false);
  expect(await accounts.isResetOpen(cutOff)).toBe(false);
  await expect(
    accounts.resetPassword(cutOff, "a brand new one"),
  ).rejects.toEqual(failure("not-found"));
  expect(findInvitation).not.toHaveBeenCalled();
  expect(findPasswordReset).not.toHaveBeenCalled();
});

describe("joining (ACC-1)", () => {
  it("needs an invitation, which works once", async () => {
    const host = await addHost();
    for (const madeUp of ["made up", "x".repeat(43)]) {
      await expect(accounts.join(madeUp, guestForm)).rejects.toEqual(
        failure("not-found"),
      );
    }
    const { secret } = await accounts.inviteToSite(host);
    expect(await accounts.isInvitationOpen(secret)).toBe(true);
    const session = await accounts.join(secret, guestForm);
    expect(await accounts.findPerson(session.secret)).toMatchObject({
      name: "Test Guest",
      email: "guest@example.com",
      isHost: false,
    });
    expect(await accounts.isInvitationOpen(secret)).toBe(false);
  });

  it("lets an invitation expire after 7 days", async () => {
    const { secret } = await accounts.inviteToSite(await addHost());
    pass(7 * day);
    await expect(accounts.join(secret, guestForm)).rejects.toEqual(
      failure("not-found", /expired/),
    );
  });

  it.each([
    ["no name", { name: "  " }, /name/],
    ["a name with hidden characters", { name: "a\u0000b" }, /name/],
    ["no real email address", { email: "guest" }, /email/],
    ["a short password", { password: "short" }, /12 characters/],
    ["a repeated password", { password: "abababababab" }, /easy to guess/],
    ["a taken email address", { email: "HOST@example.com" }, /already/],
  ])("explains %s, and keeps the invitation", async (_, change, message) => {
    const { secret } = await accounts.inviteToSite(await addHost());
    await expect(
      accounts.join(secret, { ...guestForm, ...change }),
    ).rejects.toEqual(failure("invalid-input", message));
    expect(await accounts.isInvitationOpen(secret)).toBe(true);
  });
});

describe("signing in (ACC-2, ACC-3)", () => {
  it("accepts the email address in any case", async () => {
    const host = await addHost();
    const session = await signIn(" Host@Example.com", password, null);
    expect(await accounts.findPerson(session.secret)).toEqual(host);
  });

  it("ends a session that nobody uses for 30 days", async () => {
    await addHost();
    const { secret } = await signIn(hostForm.email, password, null);
    pass(29 * day);
    expect(await accounts.findPerson(secret)).not.toBeNull();
    pass(29 * day);
    expect(await accounts.findPerson(secret)).not.toBeNull();
    pass(30 * day);
    expect(await accounts.findPerson(secret)).toBeNull();
  });

  it("ends a session after 90 days, even if used every day", async () => {
    await addHost();
    const { secret } = await signIn(hostForm.email, password, null);
    for (let i = 1; i < 90; i++) {
      pass(day);
      expect(await accounts.findPerson(secret)).not.toBeNull();
    }
    pass(day);
    expect(await accounts.findPerson(secret)).toBeNull();
  });

  it("notes that a session is used at most once a day", async () => {
    await addHost();
    const { secret } = await signIn(hostForm.email, password, null);
    const extend = vi.spyOn(store, "extendSession");
    pass(day - minute);
    await accounts.findPerson(secret);
    expect(extend).not.toHaveBeenCalled();
    pass(minute);
    await accounts.findPerson(secret);
    await accounts.findPerson(secret);
    expect(extend).toHaveBeenCalledOnce();
  });

  it("signs out the person's other devices (ACC-8)", async () => {
    const host = await addHost();
    const phone = await signIn(host.email, password, null);
    const laptop = await signIn(host.email, password, null);
    await accounts.signOutOthers(host, laptop.secret);
    expect(await accounts.findPerson(phone.secret)).toBeNull();
    expect(await accounts.findPerson(laptop.secret)).toEqual(host);
  });

  it("ends only the session that signs out", async () => {
    await addHost();
    const phone = await signIn(hostForm.email, password, null);
    const laptop = await signIn(hostForm.email, password, null);
    await accounts.signOut(phone.secret);
    expect(await accounts.findPerson(phone.secret)).toBeNull();
    expect(await accounts.findPerson(laptop.secret)).not.toBeNull();
  });

  it("says the same for a wrong password and an unknown address", async () => {
    await addHost();
    const results = await Promise.allSettled([
      signIn(hostForm.email, "wrong", null),
      signIn("nobody@example.com", "wrong", null),
    ]);
    const messages = results.map(
      (r) => r.status === "rejected" && (r.reason as Error).message,
    );
    expect(messages[0]).toMatch(/not right/);
    expect(messages[1]).toBe(messages[0]);
  });

  it("blocks an account after 10 wrong tries, then lets the person in", async () => {
    await addHost();
    const tries = Array.from({ length: 12 }, () =>
      signIn(hostForm.email, "wrong", null).catch((e: unknown) => e),
    );
    const results = await Promise.all(tries);
    expect(
      results.filter((e) => failureKind(e) === "limit-reached"),
    ).toHaveLength(2);
    await expect(signIn(hostForm.email, password, null)).rejects.toEqual(
      failure("limit-reached", /15 minutes/),
    );
    pass(15 * minute);
    await signIn(hostForm.email, password, null);
  });

  it("does not count earlier mistakes after signing in", async () => {
    await addHost();
    for (let round = 0; round < 2; round++) {
      for (let i = 0; i < 9; i++) {
        await signIn(hostForm.email, "wrong", null).catch(() => {});
      }
      await signIn(hostForm.email, password, null);
    }
  });

  it("blocks one address that tries many accounts", async () => {
    await addHost();
    for (let i = 0; i < 50; i++) {
      await store.countUp("address:192.0.2.1", clock, new Date(+clock + day));
    }
    await expect(signIn(hostForm.email, password, "192.0.2.1")).rejects.toEqual(
      failure("limit-reached"),
    );
    await signIn(hostForm.email, password, "192.0.2.2");
  });
});

describe("passwords (ACC-4, ACC-7)", () => {
  it("lets the host make a reset link that works once", async () => {
    const host = await addHost();
    const guest = await addGuest(host);
    const old = await signIn(guest.email, guestForm.password, null);
    const { secret } = await accounts.createResetLink(host, guest.id, password);
    expect(await accounts.isResetOpen(secret)).toBe(true);

    expect(await accounts.resetPassword(secret, "a brand new one")).toEqual(
      guest,
    );

    expect(await accounts.findPerson(old.secret)).toBeNull();
    expect(await accounts.isResetOpen(secret)).toBe(false);
    await expect(
      accounts.resetPassword(secret, "yet another one"),
    ).rejects.toEqual(failure("not-found"));
    await signIn(guest.email, "a brand new one", null);
  });

  it("lets a reset link expire after a day", async () => {
    const host = await addHost();
    const { secret } = await accounts.createResetLink(host, host.id, password);
    pass(day);
    await expect(
      accounts.resetPassword(secret, "a brand new one"),
    ).rejects.toEqual(failure("not-found"));
  });

  it("keeps the reset link when the new password is too short", async () => {
    const host = await addHost();
    const { secret } = await accounts.createResetLink(host, host.id, password);
    await expect(accounts.resetPassword(secret, "short")).rejects.toEqual(
      failure("invalid-input"),
    );
    expect(await accounts.isResetOpen(secret)).toBe(true);
  });

  it("changes a password only with the current one", async () => {
    const host = await addHost();
    const other = await signIn(host.email, password, null);
    await expect(
      accounts.changePassword(host, "wrong", "a brand new one"),
    ).rejects.toEqual(failure("invalid-input"));
    await accounts.changePassword(host, password, "a brand new one");
    expect(await accounts.findPerson(other.secret)).toBeNull();
    await signIn(host.email, "a brand new one", null);
  });
});

describe("deleting accounts (ACC-6)", () => {
  it("asks for the password, then deletes the account", async () => {
    const guest = await addGuest(await addHost());
    await expect(accounts.deleteOwnAccount(guest, "wrong")).rejects.toEqual(
      failure("invalid-input"),
    );
    await accounts.deleteOwnAccount(guest, guestForm.password);
    expect(await store.findPerson(guest.id)).toBeNull();
  });

  it("lets the host remove someone else, but never the host", async () => {
    const host = await addHost();
    const guest = await addGuest(host);
    await accounts.removeAccount(host, guest.id, password);
    expect(await accounts.listPeople(host)).toEqual([host]);
    await expect(
      accounts.removeAccount(host, guest.id, password),
    ).rejects.toEqual(failure("not-found"));
    await expect(
      accounts.removeAccount(host, host.id, password),
    ).rejects.toEqual(failure("invalid-input", /host/));
    await expect(accounts.deleteOwnAccount(host, password)).rejects.toEqual(
      failure("invalid-input", /host/),
    );
  });

  it("explains that a family's only owner cannot go yet (FAM-5)", async () => {
    const host = await addHost();
    const guest = await addGuest(host);
    await store.createFamily(
      { id: "family", name: "Test family", createdAt: clock },
      { id: "cookbook", name: "Test cookbook" },
      guest.id,
    );
    await expect(
      accounts.removeAccount(host, guest.id, password),
    ).rejects.toEqual(failure("invalid-input", /only owner/));
  });
});

describe("who may manage accounts", () => {
  it("asks the host for their password again (ACC-9)", async () => {
    const host = await addHost();
    const guest = await addGuest(host);
    const refused = failure("invalid-input", /password is not right/);
    // The guest's own password does not count either.
    for (const wrong of ["", guestForm.password]) {
      await expect(
        accounts.createResetLink(host, guest.id, wrong),
      ).rejects.toEqual(refused);
      await expect(
        accounts.removeAccount(host, guest.id, wrong),
      ).rejects.toEqual(refused);
    }
    expect(await accounts.listPeople(host)).toHaveLength(2);
  });

  const actions: [
    string,
    (a: Accounts, p: Person | null) => Promise<unknown>,
  ][] = [
    ["list people", (a, p) => a.listPeople(p)],
    ["invite", (a, p) => a.inviteToSite(p)],
    [
      "create a reset link",
      (a, p) => a.createResetLink(p, "someone", password),
    ],
    ["remove an account", (a, p) => a.removeAccount(p, "someone", password)],
  ];

  it.each(actions)("lets only the host %s", async (_, act) => {
    const guest = await addGuest(await addHost());
    await expect(act(accounts, null)).rejects.toEqual(failure("not-signed-in"));
    await expect(act(accounts, guest)).rejects.toEqual(failure("not-found"));
  });

  it("needs someone to be signed in to change their own account", async () => {
    await expect(accounts.changePassword(null, "", password)).rejects.toEqual(
      failure("not-signed-in"),
    );
    await expect(accounts.signOutOthers(null, "")).rejects.toEqual(
      failure("not-signed-in"),
    );
    await expect(accounts.deleteOwnAccount(null, "")).rejects.toEqual(
      failure("not-signed-in"),
    );
  });
});

function failureKind(error: unknown): string {
  return typeof error === "object" && error !== null && "kind" in error
    ? String(error.kind)
    : "";
}

describe("codes from an app (ACC-10)", () => {
  const key = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";
  const { email } = hostForm;
  const wrongCode = failure("invalid-input", /code is not right/);
  const newCode = () => codeAt(key, Math.floor(clock.getTime() / 30_000));

  /** Turns it on, and lets that first code pass. */
  async function addHostWithCodes(): Promise<Person> {
    const host = await addHost();
    await accounts.turnOnSecondStep(
      host,
      { password, key, code: newCode() },
      "",
    );
    pass(minute);
    return host;
  }

  it("asks for a code only after the right password", async () => {
    const host = await addHostWithCodes();
    await expect(
      accounts.signIn({ email, password: "wrong", code: newCode() }, null),
    ).rejects.toEqual(failure("invalid-input", /password is not right/));
    expect(await accounts.signIn({ email, password }, null)).toBe("needs-code");
    await expect(
      accounts.signIn({ email, password, code: "000000" }, null),
    ).rejects.toEqual(wrongCode);
    const session = await accounts.signIn(
      { email, password, code: ` ${newCode()} ` },
      null,
    );
    expect(session).not.toBe("needs-code");
    expect(await accounts.findPerson((session as Session).secret)).toEqual(
      host,
    );
  });

  it("takes each code from the app once", async () => {
    await addHostWithCodes();
    const code = newCode();
    await accounts.signIn({ email, password, code }, null);
    await expect(
      accounts.signIn({ email, password, code }, null),
    ).rejects.toEqual(wrongCode);
  });

  it("takes each backup code once, however it is typed", async () => {
    const host = await addHostWithCodes();
    expect(await accounts.countBackupCodes(host)).toBe(10);
    const [first] = backupCodesOf(key);
    const code = first!.toUpperCase().replace("-", " ");
    expect(
      await accounts.signIn({ email, password, code }, null),
    ).toHaveProperty("secret");
    expect(await accounts.countBackupCodes(host)).toBe(9);
    await expect(
      accounts.signIn({ email, password, code }, null),
    ).rejects.toEqual(wrongCode);
  });

  it("lets the host back in with the setup code, and the password", async () => {
    const host = await addHostWithCodes();
    const code = setupCode;
    await expect(
      accounts.signIn({ email, password: "wrong", code }, null),
    ).rejects.toEqual(failure("invalid-input", /password/));
    await accounts.signIn({ email, password, code }, null);
    await accounts.turnOffSecondStep(host, { password, code });
    await signIn(email, password, null);
  });

  it("does not take an empty setup code when none is set", async () => {
    await addHostWithCodes();
    accounts = new Accounts(store, { setupCode: null, now: () => clock });
    for (const code of ["null", "-", setupCode]) {
      await expect(
        accounts.signIn({ email, password, code }, null),
      ).rejects.toEqual(failure("invalid-input"));
    }
  });

  it("stops guessing for a day after 10 wrong codes", async () => {
    await addHostWithCodes();
    const guess = () =>
      accounts.signIn({ email, password, code: "000000" }, null);
    for (let i = 0; i < 10; i++) {
      await expect(guess()).rejects.toEqual(wrongCode);
      pass(15 * minute);
    }
    await expect(guess()).rejects.toEqual(failure("limit-reached", /a day/));
    pass(day - 150 * minute);
    await accounts.signIn({ email, password, code: newCode() }, null);
  });

  it("is turned on only with the password and a code that matches", async () => {
    const host = await addHost();
    const other = await signIn(email, password, null);
    const own = await signIn(email, password, null);
    const code = newCode();
    for (const setUp of [
      { password: "wrong", key, code },
      { password, key, code: "000000" },
      { password, key: "short", code },
    ]) {
      await expect(
        accounts.turnOnSecondStep(host, setUp, own.secret),
      ).rejects.toEqual(failure("invalid-input"));
    }
    expect(await accounts.countBackupCodes(host)).toBeNull();

    const setUp = { password, key, code };
    await accounts.turnOnSecondStep(host, setUp, own.secret);
    expect(await accounts.findPerson(other.secret)).toBeNull();
    expect(await accounts.findPerson(own.secret)).toEqual(host);
    await expect(
      accounts.turnOnSecondStep(host, setUp, own.secret),
    ).rejects.toEqual(failure("invalid-input", /already/));
  });

  it("is turned off only with the password and a code", async () => {
    const host = await addHostWithCodes();
    for (const typed of [
      { password: "wrong", code: newCode() },
      { password, code: "" },
    ]) {
      await expect(accounts.turnOffSecondStep(host, typed)).rejects.toEqual(
        failure("invalid-input"),
      );
    }
    await accounts.turnOffSecondStep(host, { password, code: newCode() });
    await signIn(email, password, null);
  });

  it("stays on after a new password", async () => {
    const host = await addHostWithCodes();
    const { secret } = await accounts.createResetLink(host, host.id, password);
    await accounts.resetPassword(secret, "a brand new one");
    expect(
      await accounts.signIn({ email, password: "a brand new one" }, null),
    ).toBe("needs-code");
  });

  it("is for the host alone", async () => {
    const guest = await addGuest(await addHost());
    const setUp = { password: guestForm.password, key, code: newCode() };
    for (const actor of [guest, null]) {
      const refused = failure(actor ? "not-found" : "not-signed-in");
      await expect(accounts.countBackupCodes(actor)).rejects.toEqual(refused);
      await expect(accounts.turnOnSecondStep(actor, setUp, "")).rejects.toEqual(
        refused,
      );
      await expect(accounts.turnOffSecondStep(actor, setUp)).rejects.toEqual(
        refused,
      );
    }
  });
});
