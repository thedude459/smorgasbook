import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { connection } from "next/server";
import type { ReactNode } from "react";
import type { Person } from "../core/accounts/person";
import { signOut } from "./actions";
import "./globals.css";
import { FormTokenField, FormTokenProvider } from "../ui/form-token";
import { getFormToken, getPerson } from "./visitor";
import { explainProblem, Unavailable } from "./with-site";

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
            <Unavailable reason={visitor} />
          </main>
        ) : (
          <FormTokenProvider token={await getFormToken()}>
            {visitor && <Menu person={visitor} />}
            <main>{children}</main>
          </FormTokenProvider>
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
    return explainProblem(error);
  }
}

function Menu({ person }: { person: Person }) {
  return (
    <header>
      <nav aria-label="Main">
        <Link href="/">Smorgasbook</Link>
        <Link href="/families">Families</Link>
        {person.isHost && <Link href="/people">People</Link>}
        <Link href="/account">Your account</Link>
      </nav>
      <form
        action={async (form) => {
          "use server";
          await signOut(form);
        }}
      >
        <FormTokenField />
        <button className="quiet">Sign out</button>
      </form>
    </header>
  );
}
