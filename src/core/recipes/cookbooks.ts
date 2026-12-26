import { randomUUID } from "node:crypto";
import { requireCookbook, requireSignedIn } from "../access";
import type { Person } from "../accounts/person";
import { AppError } from "../errors";
import { parse } from "../parse";
import type { DataStore } from "../ports/data-store";
import type { Cookbook } from "./cookbook";
import type { Recipe } from "./recipe";
import { recipeFormSchema, type RecipeForm } from "./recipe-form";

/** A cookbook with what is in it. */
export interface OpenCookbook {
  cookbook: Cookbook;
  /** Sorted by title. */
  recipes: Recipe[];
}

/** Reading and writing recipes. Each method first asks the access rule. */
export class Cookbooks {
  /** @param now - can be replaced in tests */
  constructor(
    private readonly store: DataStore,
    private readonly now: () => Date = () => new Date(),
  ) {}

  /** Opens the person's own cookbook (SHR-1). */
  async openOwn(actor: Person | null): Promise<OpenCookbook> {
    const { id: personId } = requireSignedIn(actor);
    const own = await this.store.findCookbookOf({ kind: "person", personId });
    if (!own) throw new Error("An account has no cookbook.");
    return this.open(actor, own.id);
  }

  /** @throws AppError if the person may not see this cookbook */
  async open(actor: Person | null, cookbookId: string): Promise<OpenCookbook> {
    const cookbook = await requireCookbook(this.store, actor, cookbookId);
    const recipes = await this.store.listRecipes(cookbook.id);
    recipes.sort((a, b) => a.content.title.localeCompare(b.content.title));
    return { cookbook, recipes };
  }

  /** @throws AppError if there is no such recipe the person may see */
  async findRecipe(
    actor: Person | null,
    cookbookId: string,
    recipeId: string,
  ): Promise<Recipe> {
    await requireCookbook(this.store, actor, cookbookId);
    const recipe = await this.store.findRecipe(cookbookId, recipeId);
    if (!recipe) throw noSuchRecipe();
    return recipe;
  }

  /**
   * Writes a new recipe (BOOK-1).
   *
   * @returns its id
   * @throws AppError if the form is not valid, or the person may not add to
   * this cookbook
   */
  async addRecipe(
    actor: Person | null,
    cookbookId: string,
    form: RecipeForm,
  ): Promise<string> {
    const person = requireSignedIn(actor);
    const cookbook = await requireCookbook(this.store, person, cookbookId);
    const content = parse(recipeFormSchema, form);
    const now = this.now();
    const id = randomUUID();
    await this.store.addRecipes([
      {
        id,
        cookbookId: cookbook.id,
        content: { ...content, tags: [] },
        addedBy: person.id,
        addedAt: now,
        changedBy: person.id,
        changedAt: now,
        version: 1,
        deletedAt: null,
        copiedFrom: null,
      },
    ]);
    return id;
  }

  /**
   * Saves an edit, unless someone else saved first (BOOK-2).
   *
   * @param edited - which recipe, and the version the person began with
   * @throws AppError of the kind `changed-by-someone-else`, saving nothing
   */
  async editRecipe(
    actor: Person | null,
    edited: { cookbookId: string; id: string; version: number },
    form: RecipeForm,
  ): Promise<void> {
    const person = requireSignedIn(actor);
    const { cookbookId, id, version } = edited;
    const { content } = await this.findRecipe(person, cookbookId, id);
    const outcome = await this.store.updateRecipe({
      cookbookId,
      id,
      version,
      // Keeps what the form does not show, such as tags.
      content: { ...content, ...parse(recipeFormSchema, form) },
      changedBy: person.id,
      changedAt: this.now(),
    });
    if (outcome === "missing") throw noSuchRecipe();
    if (outcome === "changed") {
      throw new AppError(
        "changed-by-someone-else",
        "This recipe was changed somewhere else while you were editing, so nothing was saved. What you wrote is still here. Open the saved recipe below, and add your changes to that one.",
      );
    }
  }
}

function noSuchRecipe(): AppError {
  return new AppError(
    "not-found",
    "This recipe is not here. It may have been deleted.",
  );
}
