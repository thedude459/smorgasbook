import type { Metadata } from "next";
import { requireSignedIn } from "../../core/access";
import { NewPasswordField, PasswordField } from "../../ui/field";
import { Form } from "../../ui/form";
import { changePassword, deleteOwnAccount } from "../actions";
import { forPage, getPerson } from "../visitor";

export const metadata: Metadata = { title: "Your account" };

export default async function AccountPage() {
  const person = await forPage(async () => requireSignedIn(await getPerson()));
  return (
    <>
      <h1>Your account</h1>
      <p>
        {person.name}, {person.email}
      </p>
      <h2>Change your password</h2>
      <Form action={changePassword} submit="Change password">
        <PasswordField label="Current password" />
        <NewPasswordField />
      </Form>
      <h2>Delete your account</h2>
      {person.isHost ? (
        <p>
          You are the host, so your account cannot be deleted. Nobody else could
          manage the site.
        </p>
      ) : (
        <details>
          <summary>Delete my account…</summary>
          <p>
            This deletes your account and everything in your own cookbook. It
            cannot be undone. Recipes you added to a family’s cookbook stay
            there.
          </p>
          <Form action={deleteOwnAccount} submit="Delete for good" danger>
            <PasswordField />
          </Form>
        </details>
      )}
    </>
  );
}
