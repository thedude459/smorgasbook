import { beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryDataStore } from "../../adapters/data/memory/memory-data-store";
import { addFamily, addPerson } from "../../../tests/people";
import type { Person } from "../accounts/person";
import type { AppErrorKind } from "../errors";
import { Families } from "./families";

let clock: Date;
let store: MemoryDataStore;
let families: Families;
let people: Record<"host" | "ann" | "ben" | "eve", Person>;

beforeEach(async () => {
  clock = new Date("2026-03-01T12:00:00.000Z");
  store = new MemoryDataStore();
  families = new Families(store, () => clock);
  people = {
    host: await addPerson(store, "host"),
    ann: await addPerson(store, "ann"),
    ben: await addPerson(store, "ben"),
    eve: await addPerson(store, "eve"),
  };
  // Ann owns a family with Ben. Eve owns another one.
  await addFamily(store, "family", people.ann, people.ben);
  await addFamily(store, "others", people.eve);
});

function failure(kind: AppErrorKind, message = /./) {
  return expect.objectContaining({
    name: "AppError",
    kind,
    message: expect.stringMatching(message),
  });
}

it("refuses an invitation that cannot be one without asking the database", async () => {
  const findInvitation = vi.spyOn(store, "findInvitation");
  expect(await families.findInvitation("x".repeat(42))).toBeNull();
  expect(findInvitation).not.toHaveBeenCalled();
  expect(await families.findInvitation("x".repeat(43))).toBeNull();
});

type Act = (who: Person | null) => Promise<unknown>;
const onlyOwners: [string, Act][] = [
  ["invite", (who) => families.invite(who, "family")],
  [
    "choose an owner",
    (who) =>
      families.setRole(who, "family", { personId: "ben", role: "owner" }),
  ],
  ["remove someone", (who) => families.removeMember(who, "family", "ben")],
  ["delete the family", (who) => families.delete(who, "family", "Test family")],
];
const anyMember: [string, Act][] = [
  ["see who is in it", (who) => families.open(who, "family")],
];

describe("who may do what", () => {
  describe.each(onlyOwners)("%s", (_, act) => {
    it("an owner may", async () => {
      await act(people.ann);
    });

    it("a member may not", async () => {
      await expect(act(people.ben)).rejects.toEqual(failure("not-allowed"));
      expect(await store.findFamilyRole("family", "ben")).toBe("member");
    });
  });

  it.each(anyMember)("any member may %s", async (_, act) => {
    await act(people.ann);
    await act(people.ben);
  });

  describe.each([...onlyOwners, ...anyMember])("%s", (_, act) => {
    // Not even the host, or an owner of another family.
    it.each(["host", "eve"] as const)("%s may not", async (who) => {
      await expect(act(people[who])).rejects.toEqual(failure("not-found"));
      expect(await store.listFamilyMembers("family")).toHaveLength(2);
    });

    it("a stranger may not", async () => {
      await expect(act(null)).rejects.toEqual(failure("not-signed-in"));
    });
  });
});

describe("starting and joining", () => {
  it("makes the person its owner, with a cookbook (FAM-1)", async () => {
    const id = await families.start(people.ben, "  Test cousins ");
    expect(await families.open(people.ben, id)).toMatchObject({
      family: { id, name: "Test cousins" },
      role: "owner",
      members: [{ person: people.ben, role: "owner" }],
    });
    const owner = { kind: "family", familyId: id } as const;
    expect(await store.findCookbookOf(owner)).toMatchObject({
      name: "Test cousins",
    });
    await expect(families.start(people.ben, " ")).rejects.toEqual(
      failure("invalid-input", /name/),
    );
    await expect(families.start(null, "Test")).rejects.toEqual(
      failure("not-signed-in"),
    );
  });

  it("lets one person join with a link (FAM-2)", async () => {
    const { secret } = await families.invite(people.ann, "family");
    expect(await families.findInvitation(secret)).toMatchObject({
      family: { name: "Test family" },
    });
    await expect(families.join(null, secret)).rejects.toEqual(
      failure("not-signed-in"),
    );
    await expect(families.join(people.ben, secret)).rejects.toEqual(
      failure("invalid-input", /already/),
    );
    await families.join(people.eve, secret);
    expect((await families.open(people.eve, "family")).role).toBe("member");
    expect(await families.findInvitation(secret)).toBeNull();
    await expect(families.join(people.host, secret)).rejects.toEqual(
      failure("not-found", /used already/),
    );
  });

  it("ends an invitation after 7 days, or with its owner (FAM-2)", async () => {
    const { secret } = await families.invite(people.ann, "family");
    await families.setRole(people.ann, "family", {
      personId: "ben",
      role: "owner",
    });
    const other = await families.invite(people.ben, "family");
    await families.removeMember(people.ann, "family", "ben");
    expect(await families.findInvitation(other.secret)).toBeNull();
    clock = new Date("2026-03-08T12:00:00.000Z");
    expect(await families.findInvitation(secret)).toBeNull();
  });

  it("tells a site invitation from a family's", async () => {
    const { Accounts } = await import("../accounts/accounts");
    const accounts = new Accounts(store, { setupCode: null, now: () => clock });
    const { secret } = await accounts.inviteToSite(people.host);
    expect(await families.findInvitation(secret)).toEqual({ family: null });
    await expect(families.join(people.eve, secret)).rejects.toEqual(
      failure("not-found"),
    );
  });
});

describe("leaving and deleting", () => {
  it("ends access when someone leaves (FAM-4)", async () => {
    await families.leave(people.ben, "family");
    await expect(families.open(people.ben, "family")).rejects.toEqual(
      failure("not-found"),
    );
    await expect(families.leave(people.ben, "family")).rejects.toEqual(
      failure("not-found"),
    );
  });

  it("always keeps an owner (FAM-5)", async () => {
    await expect(families.leave(people.ann, "family")).rejects.toEqual(
      failure("invalid-input", /needs an owner/),
    );
    await families.setRole(people.ann, "family", {
      personId: "ben",
      role: "owner",
    });
    await families.leave(people.ann, "family");
    expect((await families.open(people.ben, "family")).role).toBe("owner");
  });

  it("says when someone has left already", async () => {
    await expect(
      families.removeMember(people.ann, "family", "eve"),
    ).rejects.toEqual(failure("not-found", /no longer/));
  });

  it("deletes only when the name is right (FAM-6)", async () => {
    await expect(
      families.delete(people.ann, "family", "Test others"),
    ).rejects.toEqual(failure("invalid-input", /nothing was deleted/));
    expect(await store.findFamily("family")).not.toBeNull();
    await families.delete(people.ann, "family", " Test family ");
    expect(await store.findFamily("family")).toBeNull();
    expect(await store.findCookbook("family-book")).toBeNull();
    expect(await store.findFamily("others")).not.toBeNull();
  });
});

describe("the limit on families (FAM-7)", () => {
  const start = (who: Person) => families.start(who, "One more");

  beforeEach(async () => {
    // Ann has one already.
    for (let i = 1; i < 20; i += 1) await start(people.ann);
  });

  it("allows one person to own 20", async () => {
    await expect(start(people.ann)).rejects.toEqual(
      failure("limit-reached", /own 20 or more/),
    );
    expect(await store.listFamiliesOf("ann")).toHaveLength(20);
    await start(people.ben);
  });

  it("makes room when one is deleted, or handed over", async () => {
    await families.delete(people.ann, "family", "Test family");
    const id = await start(people.ann);
    await expect(start(people.ann)).rejects.toEqual(failure("limit-reached"));
    const { secret } = await families.invite(people.ann, id);
    await families.join(people.eve, secret);
    const change = { personId: "eve", role: "owner" } as const;
    await families.setRole(people.ann, id, change);
    await families.leave(people.ann, id);
    await start(people.ann);
  });

  it("does not count families of others", async () => {
    for (const { family } of await store.listFamiliesOf("ann")) {
      if (family.id === "family") continue;
      const { secret } = await families.invite(people.ann, family.id);
      await families.join(people.ben, secret);
    }
    expect(await store.listFamiliesOf("ben")).toHaveLength(20);
    await start(people.ben);
  });
});
