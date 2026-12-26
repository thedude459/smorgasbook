import { openSite } from "../config/site";
import { RecipeList } from "./cookbooks/recipe-list";
import { getSignedIn } from "./visitor";

export default async function HomePage() {
  const person = await getSignedIn();
  const { cookbooks } = await openSite();
  const own = await cookbooks.openOwn(person);
  return (
    <>
      <RecipeList {...own} />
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
