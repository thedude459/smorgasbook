import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { openSite } from "../../../config/site";
import type { FamilyMember } from "../../../core/ports/data-store";
import { Field } from "../../../ui/field";
import { Form } from "../../../ui/form";
import {
  deleteFamily,
  inviteToFamily,
  leaveFamily,
  removeFamilyMember,
  setFamilyRole,
} from "../../actions";
import { forPage, getSignedIn } from "../../visitor";

export const metadata: Metadata = { title: "Family" };

export default async function FamilyPage({
  params,
}: PageProps<"/families/[familyId]">) {
  const person = await getSignedIn();
  const { familyId } = await params;
  const { families, sharing } = await openSite();
  const { family, cookbookId, role, members } = await forPage(() =>
    families.open(person, familyId),
  );
  const isOwner = role === "owner";
  const shared = isOwner && (await sharing.list(person, cookbookId));
  // Also outside the forms below, because nobody tells an owner when someone
  // leaves, or when the host removes an account.
  const keptLinks = shared && (shared.isWholeShared || shared.recipes[0]) && (
    <p>
      A link someone has kept still works, also after they leave.{" "}
      <Link href={`/cookbooks/${cookbookId}/sharing`} prefetch={false}>
        See what is shared by link
      </Link>
    </p>
  );
  const theFamily = <input type="hidden" name="familyId" value={familyId} />;
  return (
    <>
      <h1>{family.name}</h1>
      <p>
        <Link href={`/cookbooks/${cookbookId}`} className="button">
          Open the cookbook
        </Link>
      </p>
      <h2>Who is in it</h2>
      {isOwner && (
        <Form action={inviteToFamily} submit="Invite someone">
          {theFamily}
        </Form>
      )}
      <ul className="people">
        {members.map((member) => (
          <li key={member.person.id}>
            <h3>{member.person.name}</h3>
            {member.role === "owner" && <p>Owner</p>}
            {isOwner && member.person.id !== person.id && (
              <ManageMember
                familyId={familyId}
                member={member}
                keptLinks={keptLinks}
              />
            )}
          </li>
        ))}
      </ul>
      {keptLinks}
      <h2>Leave</h2>
      <details>
        <summary>Leave this family…</summary>
        <p>
          You can no longer open its cookbook. Recipes you added stay there. To
          keep one, copy it to your own cookbook first.
        </p>
        <Form action={leaveFamily} submit="Leave the family" danger>
          {theFamily}
        </Form>
      </details>
      {isOwner && (
        <details>
          <summary>Delete this family…</summary>
          <p>
            This deletes the family’s cookbook with every recipe in it, for
            everyone. It cannot be undone, so download the cookbook first. You
            can restore the file into any other cookbook.
          </p>
          <p>
            <a href={`/cookbooks/${cookbookId}/download`}>
              Download the cookbook
            </a>
          </p>
          <Form action={deleteFamily} submit="Delete for good" danger>
            {theFamily}
            <Field
              label={`To be sure, type ${family.name}`}
              name="name"
              autoComplete="off"
            />
          </Form>
        </details>
      )}
    </>
  );
}

/** What an owner can do about someone else in the family. */
function ManageMember({
  familyId,
  keptLinks,
  member: { person, role },
}: {
  familyId: string;
  member: FamilyMember;
  /** What to know before someone loses access, if anything is shared. */
  keptLinks: ReactNode;
}) {
  const who = (
    <>
      <input type="hidden" name="familyId" value={familyId} />
      <input type="hidden" name="personId" value={person.id} />
    </>
  );
  const isOwner = role === "owner";
  return (
    <>
      <details>
        <summary>
          {isOwner
            ? `Make ${person.name} an ordinary member…`
            : `Make ${person.name} an owner…`}
        </summary>
        <p>
          Owners invite and remove people, choose other owners, and can delete
          the family. Everyone can write and edit recipes.
        </p>
        {isOwner && keptLinks}
        <Form
          action={setFamilyRole}
          submit={isOwner ? "Make a member" : "Make an owner"}
        >
          {who}
          <input
            type="hidden"
            name="role"
            value={isOwner ? "member" : "owner"}
          />
        </Form>
      </details>
      <details>
        <summary>Remove {person.name}…</summary>
        <p>
          They can no longer open the family’s cookbook. Recipes they added stay
          there.
        </p>
        {keptLinks}
        <Form action={removeFamilyMember} submit="Remove" danger>
          {who}
        </Form>
      </details>
    </>
  );
}
