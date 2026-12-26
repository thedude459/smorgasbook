import type { Metadata } from "next";
import { openSite } from "../../../config/site";
import { NewPasswordField } from "../../../ui/field";
import { Form } from "../../../ui/form";
import { resetPassword } from "../../actions";

export const metadata: Metadata = { title: "Choose a new password" };

export default async function ResetPage({
  params,
}: PageProps<"/reset/[secret]">) {
  const { secret } = await params;
  const { accounts } = await openSite();
  if (!(await accounts.isResetOpen(secret))) {
    return (
      <>
        <h1>This link no longer works</h1>
        <p>
          It was used already or has expired. Please ask the person who sent it
          for a new one.
        </p>
      </>
    );
  }
  return (
    <>
      <h1>Choose a new password</h1>
      <p>This signs you in here, and out on all your other devices.</p>
      <Form action={resetPassword} submit="Save and sign in">
        <input type="hidden" name="secret" value={secret} />
        <NewPasswordField />
      </Form>
    </>
  );
}
