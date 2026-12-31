import type { Metadata } from "next";
import { looksLikeSecret } from "../../../core/accounts/secrets";
import { NewPasswordField } from "../../../ui/field";
import { Form } from "../../../ui/form";
import { LinkIsOver } from "../../../ui/link-is-over";
import { resetPassword } from "../../actions";
import { withSite } from "../../with-site";

export const metadata: Metadata = { title: "Choose a new password" };

export default async function ResetPage({
  params,
}: PageProps<"/reset/[secret]">) {
  const { secret } = await params;
  const over = "This link no longer works";
  // Before opening the site, which would wake the database.
  if (!looksLikeSecret(secret)) return <LinkIsOver title={over} />;
  return withSite(async ({ accounts }) => {
    if (!(await accounts.isResetOpen(secret))) {
      return <LinkIsOver title={over} />;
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
  });
}
