import { requireCookbook, requireShareLink, requireSignedIn } from "../access";
import type { Person } from "../accounts/person";
import { newSecret } from "../accounts/secrets";
import { AppError } from "../errors";
import type { DataStore } from "../ports/data-store";
import type { Cookbook } from "../recipes/cookbook";
import type { DishPhoto, Recipe, RecipeContent } from "../recipes/recipe";
import type { Scan } from "../recipes/scan";
import type { ShareLink } from "./share-link";

/** A recipe as a guest sees it, without who added or changed it. */
export interface SharedRecipe {
  id: string;
  content: RecipeContent;
  /** Empty unless the link shows them (SHR-8). */
  scans: Scan[];
  photo: DishPhoto | null;
}

/** What a share link opens. */
export type Shared =
  | { kind: "recipe"; recipe: SharedRecipe }
  | { kind: "cookbook"; name: string; recipes: SharedRecipe[] };

/** What is shared from one cookbook. */
export interface SharedFromCookbook {
  cookbook: Cookbook;
  /** Whether the person may share the whole cookbook. */
  isOwner: boolean;
  isWholeShared: boolean;
  /** For the whole cookbook. `null` if there is none, or for owners only. */
  link: ShareLink | null;
  /** Sorted by title. */
  recipes: {
    id: string;
    content: RecipeContent;
    secret: string;
    /** Its link opens nothing, but works again if someone restores it. */
    isDeleted: boolean;
  }[];
}

/** Sharing recipes with guests, who need no account. */
export class Sharing {
  /** @param now - can be replaced in tests */
  constructor(
    private readonly store: DataStore,
    private readonly now: () => Date = () => new Date(),
  ) {}

  /**
   * Makes a link that opens one recipe (SHR-5) or, for owners, the whole
   * cookbook (SHR-6). If there is one already, it stays.
   *
   * @param recipeId - `null` for the whole cookbook
   * @returns the secret in the link
   */
  async share(
    actor: Person | null,
    cookbookId: string,
    recipeId: string | null,
  ): Promise<string> {
    const person = requireSignedIn(actor);
    await this.requireSharer(person, cookbookId, recipeId);
    if (recipeId !== null) await this.findRecipe(cookbookId, recipeId);
    const link = await this.store.addShareLink({
      secret: newSecret(),
      cookbookId,
      recipeId,
      showsScans: false,
      createdBy: person.id,
      createdAt: this.now(),
    });
    return link.secret;
  }

  /**
   * Turns a link off at once (SHR-7). Sharing again makes a different link.
   *
   * @param recipeId - `null` for the whole cookbook
   */
  async stop(
    actor: Person | null,
    cookbookId: string,
    recipeId: string | null,
  ): Promise<void> {
    await this.requireSharer(actor, cookbookId, recipeId);
    await this.store.removeShareLink(cookbookId, recipeId);
  }

  /**
   * Chooses whether guests with the link see scans (SHR-8). Old cards can
   * carry names and addresses, so they do not until someone says so.
   *
   * @param recipeId - `null` for the link to the whole cookbook
   * @throws AppError if there is no such link the person may change
   */
  async showScans(
    actor: Person | null,
    { cookbookId, recipeId }: { cookbookId: string; recipeId: string | null },
    shows: boolean,
  ): Promise<void> {
    await this.requireSharer(actor, cookbookId, recipeId);
    if (!(await this.store.setLinkShowsScans(cookbookId, recipeId, shows))) {
      throw new AppError("not-found", "This link was turned off.");
    }
  }

  /** Lists what is shared from a cookbook, for anyone who may open it. */
  async list(
    actor: Person | null,
    cookbookId: string,
  ): Promise<SharedFromCookbook> {
    const access = await requireCookbook(this.store, actor, cookbookId);
    const [links, deleted] = await Promise.all([
      this.store.listShareLinks(cookbookId),
      this.store.listDeletedRecipes(cookbookId),
    ]);
    const whole = links.find(({ recipeId }) => recipeId === null);
    const recipes = await Promise.all(
      links.map(async ({ recipeId, secret }) => {
        if (recipeId === null) return null;
        const recipe =
          deleted.find(({ id }) => id === recipeId) ??
          (await this.store.findRecipe(cookbookId, recipeId));
        if (!recipe) return null;
        const isDeleted = recipe.deletedAt !== null;
        return { id: recipeId, content: recipe.content, secret, isDeleted };
      }),
    );
    const isOwner = access.role === "owner";
    return {
      cookbook: access.cookbook,
      isOwner,
      isWholeShared: whole !== undefined,
      link: isOwner && whole ? whole : null,
      recipes: recipes.filter((recipe) => recipe !== null).sort(byTitle),
    };
  }

  /**
   * Finds the link to one recipe, for anyone who may open the recipe.
   *
   * @returns `null` if the recipe is not shared
   */
  async findLink(
    actor: Person | null,
    cookbookId: string,
    recipeId: string,
  ): Promise<ShareLink | null> {
    await requireCookbook(this.store, actor, cookbookId);
    const links = await this.store.listShareLinks(cookbookId);
    return links.find((link) => link.recipeId === recipeId) ?? null;
  }

  /**
   * Opens what a link is for. Nobody has to be signed in.
   *
   * @throws AppError of the kind `not-found` if the link does not work
   */
  async open(secret: string): Promise<Shared> {
    const link = await requireShareLink(this.store, secret);
    const { cookbookId, recipeId } = link;
    if (recipeId !== null) {
      const recipe = await this.findRecipe(cookbookId, recipeId);
      return { kind: "recipe", recipe: forGuest(recipe, link) };
    }
    const [cookbook, recipes] = await Promise.all([
      this.store.findCookbook(cookbookId),
      this.store.listRecipes(cookbookId),
    ]);
    if (!cookbook) throw noSuchRecipe();
    return {
      kind: "cookbook",
      name: cookbook.name,
      recipes: recipes.map((recipe) => forGuest(recipe, link)).sort(byTitle),
    };
  }

  /**
   * Opens one recipe through a link that covers it.
   *
   * @throws AppError of the kind `not-found` if the link does not
   */
  async openRecipe(secret: string, recipeId: string): Promise<SharedRecipe> {
    const link = await requireShareLink(this.store, secret, recipeId);
    return forGuest(await this.findRecipe(link.cookbookId, recipeId), link);
  }

  /** One recipe takes any member, the whole cookbook an owner. */
  private async requireSharer(
    actor: Person | null,
    cookbookId: string,
    recipeId: string | null,
  ): Promise<void> {
    const needed = recipeId === null ? "owner" : "member";
    await requireCookbook(this.store, actor, cookbookId, needed);
  }

  private async findRecipe(
    cookbookId: string,
    recipeId: string,
  ): Promise<Recipe> {
    const recipe = await this.store.findRecipe(cookbookId, recipeId);
    if (!recipe) throw noSuchRecipe();
    return recipe;
  }
}

function forGuest(
  { id, content, scans, photo }: Recipe,
  { showsScans }: ShareLink,
): SharedRecipe {
  return { id, content, photo, scans: showsScans ? scans : [] };
}

type Titled = Pick<SharedRecipe, "content">;

function byTitle(a: Titled, b: Titled): number {
  return a.content.title.localeCompare(b.content.title);
}

function noSuchRecipe(): AppError {
  return new AppError(
    "not-found",
    "This recipe is not here. It may have been deleted.",
  );
}
