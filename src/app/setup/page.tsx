import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Field, NewAccountFields } from "../../ui/field";
import { Form } from "../../ui/form";
import { setUp } from "../actions";
import { withSite } from "../with-site";

export const metadata: Metadata = { title: "Set up" };

export default async function SetUpPage() {
  return withSite(async ({ accounts, settings }) => {
    if (!(await accounts.needsSetUp())) redirect("/");
    return (
      <>
        <h1>Set up Smorgasbook</h1>
        {settings.setupCode === null ? (
          <p>
            Add <code>SETUP_CODE</code> to the site’s settings, with at least 16
            random characters. Then start the site again and come back here.
          </p>
        ) : (
          <>
            <p>
              This creates the host’s account, which invites everyone else. You
              need the setup code from the site’s settings.
            </p>
            <Form action={setUp} submit="Create your account">
              <Field
                label="Setup code"
                name="code"
                type="password"
                autoComplete="off"
              />
              <NewAccountFields />
            </Form>
          </>
        )}
      </>
    );
  });
}
