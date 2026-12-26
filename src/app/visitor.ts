import { cookies, headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { readSettings } from "../config/settings";
import { openSite } from "../config/site";
import { visitorAddress } from "../config/visitor-address";
import type { Session } from "../core/accounts/accounts";
import type { Person } from "../core/accounts/person";
import { AppError } from "../core/errors";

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
    if (error instanceof AppError) {
      if (error.kind === "not-signed-in") redirect("/sign-in");
      if (error.kind === "not-found") notFound();
    }
    throw error;
  }
}

export async function getAddress(): Promise<string | null> {
  const settings = readSettings(process.env);
  const forwardedFor = (await headers()).get("x-forwarded-for");
  return visitorAddress(forwardedFor, settings.behindProxy);
}

export async function getSessionSecret(): Promise<string | null> {
  const { name } = sessionCookie();
  return (await cookies()).get(name)?.value ?? null;
}

export async function keepSession(session: Session): Promise<void> {
  const { name, secure } = sessionCookie();
  (await cookies()).set(name, session.secret, {
    expires: session.expiresAt,
    httpOnly: true,
    path: "/",
    sameSite: "lax",
    secure,
  });
}

export async function forgetSession(): Promise<void> {
  const { name, secure } = sessionCookie();
  (await cookies()).set(name, "", { maxAge: 0, path: "/", secure });
}

/** Settings allow a site without HTTPS only on the host's own computer. */
function sessionCookie(): { name: string; secure: boolean } {
  const { siteUrl } = readSettings(process.env);
  const secure = siteUrl.startsWith("https:");
  // Browsers accept this prefix only from this exact site, over HTTPS.
  return { name: secure ? "__Host-session" : "session", secure };
}
