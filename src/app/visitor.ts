import { cookies, headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { openSite } from "../config/site";
import { visitorAddress } from "../config/visitor-address";
import type { Session } from "../core/accounts/accounts";
import type { Person } from "../core/accounts/person";
import { AppError } from "../core/errors";

/** Finds out who is signed in, once for each request. */
export const getPerson = cache(async (): Promise<Person | null> => {
  const { accounts } = await openSite();
  const secret = await getSessionSecret();
  return secret ? accounts.findPerson(secret) : null;
});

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
  const { settings } = await openSite();
  const forwardedFor = (await headers()).get("x-forwarded-for");
  return visitorAddress(forwardedFor, settings.behindProxy);
}

export async function getSessionSecret(): Promise<string | null> {
  const { name } = await sessionCookie();
  return (await cookies()).get(name)?.value ?? null;
}

export async function keepSession(session: Session): Promise<void> {
  const { name, secure } = await sessionCookie();
  (await cookies()).set(name, session.secret, {
    expires: session.expiresAt,
    httpOnly: true,
    path: "/",
    sameSite: "lax",
    secure,
  });
}

export async function forgetSession(): Promise<void> {
  const { name, secure } = await sessionCookie();
  (await cookies()).set(name, "", { maxAge: 0, path: "/", secure });
}

/** Settings allow a site without HTTPS only on the host's own computer. */
async function sessionCookie(): Promise<{ name: string; secure: boolean }> {
  const { settings } = await openSite();
  const secure = settings.siteUrl.startsWith("https:");
  // Browsers accept this prefix only from this exact site, over HTTPS.
  return { name: secure ? "__Host-session" : "session", secure };
}
