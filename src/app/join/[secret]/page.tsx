import type { Metadata } from "next";
import { openSite } from "../../../config/site";
import { NewAccountFields } from "../../../ui/field";
import { Form } from "../../../ui/form";
import { join } from "../../actions";
import { getPerson } from "../../visitor";

export const metadata: Metadata = { title: "Join" };

export default async function JoinPage({
  params,
}: PageProps<"/join/[secret]">) {
  const { secret } = await params;
  const { accounts } = await openSite();
  if (await getPerson()) {
    return (
      <>
        <h1>You are signed in already</h1>
        <p>This invitation is for someone who has no account yet.</p>
      </>
    );
  }
  if (!(await accounts.isInvitationOpen(secret))) {
    return (
      <>
        <h1>This invitation no longer works</h1>
        <p>
          It was used already or has expired. Please ask the person who sent it
          for a new one.
        </p>
      </>
    );
  }
  return (
    <>
      <h1>You are invited to Smorgasbook</h1>
      <p>
        It is a home for family recipes. Create an account to get a cookbook of
        your own.
      </p>
      <Form action={join} submit="Create your account">
        <input type="hidden" name="secret" value={secret} />
        <NewAccountFields />
      </Form>
      <p className="note">
        Other people cannot open your cookbook here. The host, who runs this
        site, could still read what it stores.
      </p>
    </>
  );
}
