import type { Metadata } from "next";
import Link from "next/link";
import { version } from "../../../package.json";
import { openSite } from "../../config/site";
import { NewPasswordField, PasswordField } from "../../ui/field";
import { Form } from "../../ui/form";
import { FormTokenField } from "../../ui/form-token";
import {
  changePassword,
  deleteOwnAccount,
  signOut,
  signOutOthers,
} from "../actions";
import { getSignedIn } from "../visitor";

export const metadata: Metadata = { title: "Your account" };

export default async function AccountPage() {
  const person = await getSignedIn();
  const { accounts, cookbooks } = await openSite();
  const [own] = await cookbooks.list(person);
  return (
    <>
      <h1>Your account</h1>
      <p>
        {person.name}, {person.email}
      </p>
      {person.isHost && (
        <ul className="links">
          <li>
            <Link href="/people" prefetch={false}>
              People on this site
            </Link>
          </li>
        </ul>
      )}
      <form
        action={async (form) => {
          "use server";
          await signOut(form);
        }}
      >
        <FormTokenField />
        <button className="quiet">Sign out</button>
      </form>
      <h2>Other devices</h2>
      <p>
        Lost a phone, or signed in on someone else’s? This device stays signed
        in.
      </p>
      <Form action={signOutOthers} submit="Sign out my other devices" />
      <h2>Change your password</h2>
      <Form action={changePassword} submit="Change password">
        <PasswordField label="Current password" />
        <NewPasswordField />
      </Form>
      {person.isHost && (
        <SecondStep codesLeft={await accounts.countBackupCodes(person)} />
      )}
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
          <p>
            <a href={`/cookbooks/${own!.id}/download`}>
              Download your cookbook first
            </a>
          </p>
          <Form action={deleteOwnAccount} submit="Delete for good" danger>
            <PasswordField />
          </Form>
        </details>
      )}
      {person.isHost && <Version />}
    </>
  );
}

/** Whether signing in takes a code too (ACC-10). */
function SecondStep({ codesLeft }: { codesLeft: number | null }) {
  const isOn = codesLeft !== null;
  return (
    <>
      <h2>Codes from an app</h2>
      <p>
        {isOn
          ? `On. Signing in takes a code from your authenticator app. You have ${codesLeft} of 10 backup codes left.`
          : "As the host, you can help others back in and remove accounts. A code from an app on your phone keeps out someone who finds out your password."}
      </p>
      <ul className="links">
        <li>
          <Link href="/account/codes" prefetch={false}>
            {isOn ? "Turn codes off, or change phones" : "Turn on codes"}
          </Link>
        </li>
      </ul>
    </>
  );
}

/** Tells the host which version runs, for when they report a problem. */
function Version() {
  const commit = process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 12);
  return (
    <p className="note">
      Smorgasbook {version} beta{commit && `, ${commit}`}
    </p>
  );
}
