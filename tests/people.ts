import type { MemoryDataStore } from "../src/adapters/data/memory/memory-data-store";
import type { Person } from "../src/core/accounts/person";

const start = new Date("2026-03-01T12:00:00.000Z");
const end = new Date("2099-01-01T00:00:00.000Z");

/** Adds a made-up person, whose cookbook is called `<id>-book`. */
export async function addPerson(
  store: MemoryDataStore,
  id: string,
): Promise<Person> {
  const isHost = (await store.listPeople()).length === 0;
  const person = {
    id,
    name: `Test ${id}`,
    email: `${id}@example.com`,
    isHost,
    createdAt: start,
  };
  const account = {
    person,
    passwordHash: "hash",
    cookbookId: `${id}-book`,
    cookbookName: "My cookbook",
  };
  if (isHost) {
    await store.createHost(account);
    return person;
  }
  const [host] = await store.listPeople();
  const tokenHash = `invite-${id}`;
  const createdBy = host!.id;
  const invitation = { tokenHash, familyId: null, createdBy, expiresAt: end };
  await store.addInvitation(invitation);
  await store.createAccount(account, tokenHash, start);
  return person;
}

/** Adds a made-up family, whose cookbook is called `<id>-book`. */
export async function addFamily(
  store: MemoryDataStore,
  id: string,
  owner: Person,
  ...members: Person[]
): Promise<void> {
  const name = `Test ${id}`;
  const family = { id, name, createdAt: start };
  await store.createFamily(family, { id: `${id}-book`, name }, owner.id);
  for (const member of members) {
    const tokenHash = `invite-${member.id}-to-${id}`;
    await store.addInvitation({
      tokenHash,
      familyId: id,
      createdBy: owner.id,
      expiresAt: end,
    });
    await store.joinFamily(member.id, tokenHash, start);
  }
}
