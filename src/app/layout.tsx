import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { connection } from "next/server";
import type { ReactNode } from "react";
import { SettingsError } from "../config/settings";
import type { Person } from "../core/accounts/person";
import { AppError } from "../core/errors";
import { signOut } from "./actions";
import "./globals.css";
import { getPerson } from "./visitor";

export const metadata: Metadata = {
  title: { default: "Smorgasbook", template: "%s · Smorgasbook" },
  description: "The open source family cookbook.",
};

export const viewport: Viewport = { colorScheme: "light dark" };

export default async function RootLayout({
  children,
}: {
  children: ReactNode;
}) {
  // Every page depends on who asks, and gets its own code for scripts.
  await connection();
  const visitor = await findVisitor();
  return (
    <html lang="en">
      <body>
        {typeof visitor === "string" ? (
          <main>
            <h1>Smorgasbook is not available</h1>
            <p role="alert">{visitor}</p>
          </main>
        ) : (
          <>
            {visitor && <Menu person={visitor} />}
            <main>{children}</main>
          </>
        )}
      </body>
    </html>
  );
}

/** @returns text to show instead of the page if the site cannot be used */
async function findVisitor(): Promise<Person | null | string> {
  try {
    return await getPerson();
  } catch (error) {
    if (error instanceof SettingsError) {
      return `The host has to fix a setting. ${error.message}`;
    }
    if (error instanceof AppError && error.kind === "service-unavailable") {
      return error.message;
    }
    throw error;
  }
}

function Menu({ person }: { person: Person }) {
  return (
    <header>
      <nav aria-label="Main">
        <Link href="/">Smorgasbook</Link>
        {person.isHost && <Link href="/people">People</Link>}
        <Link href="/account">Your account</Link>
      </nav>
      <form
        action={async () => {
          "use server";
          await signOut();
        }}
      >
        <button className="quiet">Sign out</button>
      </form>
    </header>
  );
}
