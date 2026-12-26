import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { readSettings } from "../../config/settings";
import { EmailField, PasswordField } from "../../ui/field";
import { Form } from "../../ui/form";
import { signIn } from "../actions";
import { getPerson } from "../visitor";

export const metadata: Metadata = { title: "Sign in" };

export default async function SignInPage({
  searchParams,
}: PageProps<"/sign-in">) {
  if (await getPerson()) redirect("/");
  const { setupCode } = readSettings(process.env);
  // Someone with an account who opened an invitation goes back to it.
  const { invitation } = await searchParams;
  return (
    <>
      <h1>Smorgasbook</h1>
      <p>A little of everything, from everyone at the table.</p>
      <Form action={signIn} submit="Sign in">
        {typeof invitation === "string" && (
          <input type="hidden" name="invitation" value={invitation} />
        )}
        <EmailField />
        <PasswordField />
      </Form>
      <p className="note">
        Forgot your password, or want to join? Ask the person who runs this site
        for a link.
      </p>
      {setupCode !== null && (
        // Shown by the setting alone, because asking the database whether the
        // site is new would wake it for every visitor.
        <p className="note">
          Is this site new? <Link href="/setup">Set it up</Link>
        </p>
      )}
    </>
  );
}
