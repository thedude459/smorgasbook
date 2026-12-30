import { openSite } from "../config/site";
import { RecipeList } from "./cookbooks/recipe-list";
import { getSignedIn } from "./visitor";

export default async function HomePage() {
  const person = await getSignedIn();
  const { cookbooks, scans } = await openSite();
  const [own, all] = await Promise.all([
    cookbooks.openOwn(person),
    cookbooks.list(person),
  ]);
  return <RecipeList {...own} all={all} keepsScans={scans !== null} />;
}
