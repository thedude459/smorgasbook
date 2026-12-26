import type { Metadata } from "next";
import Link from "next/link";
import { openSite } from "../../config/site";
import { Field } from "../../ui/field";
import { Form } from "../../ui/form";
import { startFamily } from "../actions";
import { getSignedIn } from "../visitor";

export const metadata: Metadata = { title: "Families" };

export default async function FamiliesPage() {
  const person = await getSignedIn();
  const { cookbooks } = await openSite();
  const families = (await cookbooks.list(person)).filter(
    ({ owner }) => owner.kind === "family",
  );
  return (
    <>
      <h1>Families</h1>
      {families.length === 0 ? (
        <p>
          You are not in a family yet. Start one below, or ask for an invitation
          to one.
        </p>
      ) : (
        <ul className="recipes">
          {families.map(({ id, name }) => (
            <li key={id}>
              <Link href={`/cookbooks/${id}`} prefetch={false}>
                <strong>{name}</strong>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <h2>Start a family</h2>
      <p>
        A family shares one cookbook. Everyone you invite can read and edit its
        recipes.
      </p>
      <Form action={startFamily} submit="Start a family">
        <Field
          label="Name of the family"
          name="name"
          maxLength={100}
          hint="For example, The Lindgrens"
        />
      </Form>
    </>
  );
}
