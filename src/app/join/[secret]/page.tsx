import type { Metadata } from "next";
import Link from "next/link";
import { NewAccountFields } from "../../../ui/field";
import { Form } from "../../../ui/form";
import { join, joinFamily } from "../../actions";
import { getPerson } from "../../visitor";
import { withSite } from "../../with-site";

export const metadata: Metadata = { title: "Join" };

export default async function JoinPage({
  params,
}: PageProps<"/join/[secret]">) {
  const { secret } = await params;
  return withSite(async ({ families }) => {
    const [person, invitation] = await Promise.all([
      getPerson(),
      families.findInvitation(secret),
    ]);
    if (!invitation) {
      return (
        <>
          <h1>This invitation no longer works</h1>
          <p>
            It was used already or has expired. Please ask the person who sent
            it for a new one.
          </p>
        </>
      );
    }
    const { family } = invitation;
    if (person && !family) {
      return (
        <>
          <h1>You are signed in already</h1>
          <p>This invitation is for someone who has no account yet.</p>
        </>
      );
    }
    if (person) {
      return (
        <>
          <h1>Join {family?.name}</h1>
          <p>
            You can then read and edit the recipes in this family’s cookbook.
            They cannot open your own cookbook.
          </p>
          <Form action={joinFamily} submit="Join this family">
            <input type="hidden" name="secret" value={secret} />
          </Form>
        </>
      );
    }
    return (
      <>
        <h1>You are invited to {family?.name ?? "Smorgasbook"}</h1>
        <p>
          {family
            ? "The family keeps its recipes in Smorgasbook. Create an account to read and add to them. You also get a cookbook of your own."
            : "It is a home for family recipes. Create an account to get a cookbook of your own."}
        </p>
        {family && (
          <p>
            <Link href={`/sign-in?invitation=${secret}`}>
              I have an account already
            </Link>
          </p>
        )}
        <Form action={join} submit="Create your account">
          <input type="hidden" name="secret" value={secret} />
          <NewAccountFields />
        </Form>
        <p className="note">
          Other people cannot open your own cookbook. The host, who runs this
          site, could still read what it stores.
        </p>
      </>
    );
  });
}
