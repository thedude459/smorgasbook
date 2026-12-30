import type { Metadata } from "next";
import { openSite } from "../../config/site";
import { requireHost } from "../../core/access";
import { BackLink } from "../../ui/back-link";
import { PasswordField } from "../../ui/field";
import { Form } from "../../ui/form";
import { createResetLink, invite, removeAccount } from "../actions";
import { forPage, getPerson } from "../visitor";

export const metadata: Metadata = { title: "People" };

export default async function PeoplePage() {
  // Before opening the site, so that strangers do not wake the database.
  const host = await forPage(async () => requireHost(await getPerson()));
  const { accounts } = await openSite();
  const people = await accounts.listPeople(host);
  return (
    <>
      <BackLink href="/account">Back to your account</BackLink>
      <h1>People</h1>
      <p>
        Everyone with an account on this site. You cannot see their recipes.
      </p>
      <Form action={invite} submit="Invite someone" />
      <ul className="people">
        {people.map((person) => (
          <li key={person.id}>
            <h2>{person.name}</h2>
            <p>
              {person.email}
              {person.isHost && " (host)"}
            </p>
            {!person.isHost && (
              <>
                <details>
                  <summary>
                    Help {person.name} with a forgotten password…
                  </summary>
                  <p>
                    This makes a link for choosing a new password. Whoever has
                    the link can open their cookbook, so send it only to them.
                  </p>
                  <Form action={createResetLink} submit="Make a link">
                    <input type="hidden" name="personId" value={person.id} />
                    <PasswordField label="Your own password" />
                  </Form>
                </details>
                <details>
                  <summary>Remove {person.name}…</summary>
                  <p>
                    This deletes their account and everything in their own
                    cookbook. It cannot be undone. Recipes they added to a
                    family’s cookbook stay there.
                  </p>
                  <p>
                    Links they have kept to a family’s recipes still work. An
                    owner of the family can turn those off.
                  </p>
                  <Form action={removeAccount} submit="Remove for good" danger>
                    <input type="hidden" name="personId" value={person.id} />
                    <PasswordField label="Your own password" />
                  </Form>
                </details>
              </>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}
