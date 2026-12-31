import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { CodeFieldIfNeeded, EmailField, PasswordField } from "../../ui/field";
import { Form } from "../../ui/form";
import { Logo } from "../../ui/logo";
import { JarLabel, Table } from "../../ui/table";
import { signIn } from "../actions";
import { isNewSite } from "../is-new-site";
import { getPerson } from "../visitor";

export const metadata: Metadata = { title: "Sign in" };

export default async function SignInPage({
  searchParams,
}: PageProps<"/sign-in">) {
  if (await getPerson()) redirect("/");
  // Someone with an account who opened an invitation goes back to it.
  const { invitation } = await searchParams;
  return (
    <>
      <Table>
        <Logo />
        <JarLabel title="Smorgasbook">
          A little of everything, from everyone at the table.
        </JarLabel>
      </Table>
      <h2>Welcome</h2>
      <Form action={signIn} submit="Sign in">
        {typeof invitation === "string" && (
          <input type="hidden" name="invitation" value={invitation} />
        )}
        <EmailField />
        <PasswordField />
        <CodeFieldIfNeeded />
      </Form>
      <p className="note">
        Forgot your password, or want to join? Ask the person who runs this site
        for a link.
      </p>
      {(await isNewSite()) && (
        <p className="note">
          Is this site new? <Link href="/setup">Set it up</Link>
        </p>
      )}
    </>
  );
}
