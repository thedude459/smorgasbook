import { redirect } from "next/navigation";
import { openSite } from "../config/site";
import { getPerson } from "./visitor";

export default async function HomePage() {
  const person = await getPerson();
  if (!person) {
    const { accounts } = await openSite();
    redirect((await accounts.needsSetUp()) ? "/setup" : "/sign-in");
  }
  return (
    <>
      <h1>Welcome, {person.name}</h1>
      <p>
        Your cookbook is ready, but you cannot add recipes yet. That comes next.
      </p>
      {person.isHost && (
        <p className="build">
          Beta{" "}
          {process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 12) ??
            "without a commit"}
        </p>
      )}
    </>
  );
}
