import type { Metadata } from "next";
import { openSite } from "../../../config/site";
import {
  authenticatorLink,
  backupCodesOf,
  newAuthenticatorKey,
} from "../../../core/accounts/authenticator";
import { BackLink } from "../../../ui/back-link";
import { CodeField, PasswordField } from "../../../ui/field";
import { Form } from "../../../ui/form";
import { QrCode } from "../../../ui/qr-code";
import { turnOffSecondStep, turnOnSecondStep } from "../../actions";
import { forPage, getSignedIn } from "../../visitor";

export const metadata: Metadata = { title: "Codes from an app" };

export default async function CodesPage() {
  const person = await getSignedIn();
  const { accounts, settings } = await openSite();
  const codesLeft = await forPage(() => accounts.countBackupCodes(person));
  const site = new URL(settings.siteUrl).host;
  return (
    <>
      <BackLink href="/account">Your account</BackLink>
      <h1>Codes from an app</h1>
      {codesLeft === null ? (
        <TurnOn names={{ site, email: person.email }} />
      ) : (
        <TurnOff codesLeft={codesLeft} />
      )}
    </>
  );
}

function TurnOn({ names }: { names: { site: string; email: string } }) {
  // Not kept anywhere until a code shows that it is in the app.
  const key = newAuthenticatorKey();
  const link = authenticatorLink(key, names);
  return (
    <>
      <p>
        After your password, signing in will also take a code from an
        authenticator app on your phone. Your password manager may have one
        built in.
      </p>
      <h2>1. Add this site to the app</h2>
      <p>Scan this with the app:</p>
      <div className="app-code">
        <QrCode link={link} label="QR code for your authenticator app" />
      </div>
      <p>
        On your phone already? <a href={link}>Open it in the app</a>, or type
        this key there: <code>{key.match(/.{4}/g)!.join(" ")}</code>
      </p>
      <h2>2. Keep these backup codes</h2>
      <p>
        Write them down or print them, and keep them away from your phone. Each
        one works once in place of a code. They are not shown again.
      </p>
      <ul className="backup-codes">
        {backupCodesOf(key).map((code) => (
          <li key={code}>
            <code>{code}</code>
          </li>
        ))}
      </ul>
      <h2>3. Turn it on</h2>
      <p>This signs out your other devices.</p>
      <Form action={turnOnSecondStep} submit="Turn on codes">
        <input type="hidden" name="key" value={key} />
        <PasswordField label="Your password" />
        <CodeField hint="The 6 digits that the app shows now." />
      </Form>
    </>
  );
}

function TurnOff({ codesLeft }: { codesLeft: number }) {
  return (
    <>
      <p>
        Signing in takes a code from your authenticator app. You have{" "}
        {codesLeft} of 10 backup codes left.
      </p>
      <h2>Turn codes off</h2>
      <p>
        For a new phone or new backup codes, turn codes off and then on again.
      </p>
      <Form action={turnOffSecondStep} submit="Turn off codes" danger>
        <PasswordField label="Your password" />
        <CodeField hint="From the app, or a backup code. Lost both? Use the setup code from this site’s settings." />
      </Form>
    </>
  );
}
