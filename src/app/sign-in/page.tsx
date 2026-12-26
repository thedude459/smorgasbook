import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { EmailField, PasswordField } from "../../ui/field";
import { Form } from "../../ui/form";
import { signIn } from "../actions";
import { getPerson } from "../visitor";

export const metadata: Metadata = { title: "Sign in" };

export default async function SignInPage() {
  if (await getPerson()) redirect("/");
  return (
    <>
      <h1>Smorgasbook</h1>
      <p>A little of everything, from everyone at the table.</p>
      <Form action={signIn} submit="Sign in">
        <EmailField />
        <PasswordField />
      </Form>
      <p className="note">
        Forgot your password, or want to join? Ask the person who runs this site
        for a link.
      </p>
    </>
  );
}
