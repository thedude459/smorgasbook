import { cookies, headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { describeCookie } from "../config/cookies";
import { isFormToken, makeFormToken } from "../config/form-token";
import { readSettings } from "../config/settings";
import { openSite } from "../config/site";
import { visitorAddress } from "../config/visitor-address";
import { looksLikeSecret } from "../core/accounts/secrets";
import type { Session } from "../core/accounts/accounts";
import type { Person } from "../core/accounts/person";
import { isAppError } from "../core/errors";

/**
 * Finds out who is signed in, once for each request.
 *
 * Leaves the database alone when nobody is. Small databases sleep when unused
 * and have a monthly limit, which passing bots could otherwise use up.
 */
export const getPerson = cache(async (): Promise<Person | null> => {
  const secret = await getSessionSecret();
  if (!secret) return null;
  const { accounts } = await openSite();
  return accounts.findPerson(secret);
});

/** For pages that need someone signed in. Sends others to sign in. */
export async function getSignedIn(): Promise<Person> {
  return (await getPerson()) ?? redirect("/sign-in");
}

/** Runs a rule for a page, and sends people elsewhere if it refuses. */
export async function forPage<T>(rule: () => T | Promise<T>): Promise<T> {
  try {
    return await rule();
  } catch (error) {
    if (isAppError(error)) {
      if (error.kind === "not-signed-in") redirect("/sign-in");
      if (error.kind === "not-found" || error.kind === "not-allowed") {
        notFound();
      }
    }
    throw error;
  }
}

export async function getAddress(): Promise<string | null> {
  const settings = readSettings(process.env);
  const forwardedFor = (await headers()).get("x-forwarded-for");
  return visitorAddress(forwardedFor, settings.behindProxy);
}

/** @returns `null` also for a made-up cookie that cannot be a session's */
export async function getSessionSecret(): Promise<string | null> {
  const { name } = describeCookie("session");
  const secret = (await cookies()).get(name)?.value ?? "";
  return looksLikeSecret(secret) ? secret : null;
}

/** Signs this browser in. Ends the session it had, which nobody needs now. */
export async function keepSession(session: Session): Promise<void> {
  const previous = await getSessionSecret();
  if (previous) {
    const { accounts } = await openSite();
    await accounts.signOut(previous);
  }
  const { name, secure } = describeCookie("session");
  (await cookies()).set(name, session.secret, {
    expires: session.expiresAt,
    httpOnly: true,
    path: "/",
    sameSite: "lax",
    secure,
  });
}

export async function forgetSession(): Promise<void> {
  const { name, secure } = describeCookie("session");
  (await cookies()).set(name, "", { maxAge: 0, path: "/", secure });
}

/** Makes the token for the forms on one page. */
export async function getFormToken(): Promise<string> {
  const key = await getFormKey();
  return key ? makeFormToken(key) : "";
}

/** @returns whether a form came from one of our own pages */
export async function isOurForm(token: string): Promise<boolean> {
  return isFormToken(await getFormKey(), token);
}

/** The key is set by `src/proxy.ts`, before any page is made. */
async function getFormKey(): Promise<string | undefined> {
  const { name } = describeCookie("form-key");
  return (await cookies()).get(name)?.value;
}
