import { randomUUID } from "node:crypto";
import { requireCookbook, requireSignedIn } from "../access";
import type { Person } from "../accounts/person";
import { AppError } from "../errors";
import { parse } from "../parse";
import type { DataStore } from "../ports/data-store";
import type { Cookbook } from "./cookbook";
import {
  fingerprint,
  MAX_FILE_BYTES,
  MAX_RECIPES,
  listScanFiles,
  readCookbookFile,
  writeCookbookFile,
  type ScanFile,
} from "./cookbook-file";
import type { Recipe, RecipeContent } from "./recipe";
import {
  recipeFormFor,
  recipeFormSchema,
  type RecipeForm,
} from "./recipe-form";

const KEEP_DELETED_MS = 30 * 24 * 60 * 60_000;

/** A cookbook with what is in it. */
export interface OpenCookbook {
  cookbook: Cookbook;
  /** Sorted by title. */
  recipes: Recipe[];
  /** Whether the person may download and restore the whole cookbook. */
  isOwner: boolean;
}

/** A recipe that can still be restored. */
export interface DeletedRecipe {
  recipe: Recipe;
  deletedAt: Date;
  /** When it is removed for good. */
  goneAfter: Date;
}

/** A recipe with the names that go with it. */
export interface OpenRecipe {
  recipe: Recipe;
  cookbook: Cookbook;
  /**
   * Who added it and who last changed it (SHR-2). `null` in a personal
   * cookbook, and each name is `null` once that person's account is gone.
   */
  credits: { addedBy: string | null; changedBy: string | null } | null;
}

/** A scan or photo to restore after its recipe. */
export interface FileToRestore {
  recipeId: string;
  /** Seen from the file with the recipes. */
  path: string;
  /** Of the dish, and not of the original. */
  isPhoto: boolean;
}

/** Reading and writing recipes. Each method first asks the access rule. */
export class Cookbooks {
  /** @param now - can be replaced in tests */
  constructor(
    private readonly store: DataStore,
    private readonly now: () => Date = () => new Date(),
  ) {}

  /** Lists every cookbook the person can open, their own first (FAM-3). */
  async list(actor: Person | null): Promise<Cookbook[]> {
    const { id: personId } = requireSignedIn(actor);
    const memberships = await this.store.listFamiliesOf(personId);
    const [own, ...families] = await Promise.all([
      this.store.findCookbookOf({ kind: "person", personId }),
      ...memberships.map(({ family }) =>
        this.store.findCookbookOf({ kind: "family", familyId: family.id }),
      ),
    ]);
    const isFound = (each: Cookbook | null | undefined) => each != null;
    families.sort((a, b) => (a?.name ?? "").localeCompare(b?.name ?? ""));
    return [own, ...families].filter(isFound);
  }

  /** Opens the person's own cookbook (SHR-1). */
  async openOwn(actor: Person | null): Promise<OpenCookbook> {
    const { id: personId } = requireSignedIn(actor);
    const own = await this.store.findCookbookOf({ kind: "person", personId });
    if (!own) throw new Error("An account has no cookbook.");
    return this.open(actor, own.id);
  }

  /** @throws AppError if the person may not see this cookbook */
  async open(actor: Person | null, cookbookId: string): Promise<OpenCookbook> {
    const access = await requireCookbook(this.store, actor, cookbookId);
    const [recipes] = await Promise.all([
      this.listByTitle(cookbookId),
      this.clearDeleted(cookbookId),
    ]);
    return {
      cookbook: access.cookbook,
      recipes,
      isOwner: access.role === "owner",
    };
  }

  /** @throws AppError if there is no such recipe the person may see */
  async findRecipe(
    actor: Person | null,
    cookbookId: string,
    recipeId: string,
  ): Promise<Recipe> {
    return (await this.openRecipe(actor, cookbookId, recipeId)).recipe;
  }

  /** @throws AppError if there is no such recipe the person may see */
  async openRecipe(
    actor: Person | null,
    cookbookId: string,
    recipeId: string,
  ): Promise<OpenRecipe> {
    const { cookbook } = await requireCookbook(this.store, actor, cookbookId);
    const recipe = await this.store.findRecipe(cookbookId, recipeId);
    if (!recipe) throw noSuchRecipe();
    if (cookbook.owner.kind === "person") {
      return { recipe, cookbook, credits: null };
    }
    const [addedBy, changedBy] = await Promise.all([
      this.store.findPerson(recipe.addedBy),
      this.store.findPerson(recipe.changedBy),
    ]);
    const credits = {
      addedBy: addedBy?.name ?? null,
      changedBy: changedBy?.name ?? null,
    };
    return { recipe, cookbook, credits };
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
    await requireCookbook(this.store, person, cookbookId);
    const content = { ...parse(recipeFormSchema, form), tags: [] };
    const recipe = this.newRecipe(person, cookbookId, content);
    await this.addAll(cookbookId, [recipe]);
    return recipe.id;
  }

  /**
   * Copies a recipe to another cookbook, with its files and credit (SHR-3,
   * SHR-4). Later edits to either do not affect the other.
   *
   * @returns the id of the copy
   * @throws AppError if the person may not open both cookbooks
   */
  async copyRecipe(
    actor: Person | null,
    from: { cookbookId: string; id: string },
    toCookbookId: string,
  ): Promise<string> {
    const person = requireSignedIn(actor);
    const recipe = await this.findRecipe(person, from.cookbookId, from.id);
    await requireCookbook(this.store, person, toCookbookId);
    const copy = {
      ...this.newRecipe(person, toCookbookId, recipe.content),
      scans: recipe.scans,
      photo: recipe.photo,
      copiedFrom: recipe.id,
    };
    await this.addAll(toCookbookId, [copy]);
    return copy.id;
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
      content: { ...content, ...parse(recipeFormFor(content), form) },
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

  /**
   * Deletes a recipe, which can be undone for 30 days (BOOK-10).
   *
   * @throws AppError if there is no such recipe the person may change
   */
  async deleteRecipe(
    actor: Person | null,
    cookbookId: string,
    recipeId: string,
  ): Promise<void> {
    await requireCookbook(this.store, actor, cookbookId);
    if (!(await this.store.deleteRecipe(cookbookId, recipeId, this.now()))) {
      throw noSuchRecipe();
    }
  }

  /** Lists what can still be restored, the last deleted first (BOOK-10). */
  async listDeleted(
    actor: Person | null,
    cookbookId: string,
  ): Promise<{ cookbook: Cookbook; deleted: DeletedRecipe[] }> {
    const { cookbook } = await requireCookbook(this.store, actor, cookbookId);
    await this.clearDeleted(cookbookId);
    const deleted = (await this.store.listDeletedRecipes(cookbookId)).map(
      (recipe) => {
        const deletedAt = recipe.deletedAt!;
        const goneAfter = new Date(deletedAt.getTime() + KEEP_DELETED_MS);
        return { recipe, deletedAt, goneAfter };
      },
    );
    deleted.sort((a, b) => b.deletedAt.getTime() - a.deletedAt.getTime());
    return { cookbook, deleted };
  }

  /**
   * Undoes a delete (BOOK-10).
   *
   * @throws AppError if it was restored already, or is gone for good
   */
  async restoreRecipe(
    actor: Person | null,
    cookbookId: string,
    recipeId: string,
  ): Promise<void> {
    await requireCookbook(this.store, actor, cookbookId);
    await this.clearDeleted(cookbookId);
    if (!(await this.store.restoreRecipe(cookbookId, recipeId))) {
      throw new AppError(
        "not-found",
        "This recipe is no longer among the deleted ones. Someone may have restored it already.",
      );
    }
  }

  /** Finds a cookbook for someone who may download and restore all of it. */
  async openAsOwner(
    actor: Person | null,
    cookbookId: string,
  ): Promise<Cookbook> {
    const needed = "owner";
    return (await requireCookbook(this.store, actor, cookbookId, needed))
      .cookbook;
  }

  /**
   * Writes the whole cookbook as one file (BOOK-8). Owners only.
   *
   * @param withScans - whether the scans can go beside it
   * @returns also which scans those are, and where they go
   */
  async download(
    actor: Person | null,
    cookbookId: string,
    withScans: boolean,
  ): Promise<{ name: string; file: string; scans: ScanFile[] }> {
    const { name } = await this.openAsOwner(actor, cookbookId);
    const all = await this.listByTitle(cookbookId);
    const recipes = withScans
      ? all
      : all.map((recipe) => ({ ...recipe, scans: [], photo: null }));
    const file = writeCookbookFile(name, recipes);
    return { name, file, scans: listScanFiles(recipes) };
  }

  /**
   * Adds the recipes from a downloaded file (BOOK-9). Owners only.
   *
   * It never changes a recipe that is here. One that says exactly the same is
   * not added again, so restoring twice does no harm. The recipes count as
   * added now, by this person, because a file cannot prove who wrote them.
   *
   * @returns how many were added, how many were here already, and where the
   * scans and photos of all of them are, seen from the file
   * @throws AppError if the file cannot be used, adding nothing
   */
  async restore(
    actor: Person | null,
    cookbookId: string,
    file: string,
  ): Promise<{
    added: number;
    skipped: number;
    scans: FileToRestore[];
  }> {
    const person = requireSignedIn(actor);
    await this.openAsOwner(person, cookbookId);
    if (Buffer.byteLength(file) > MAX_FILE_BYTES) {
      throw new AppError("invalid-input", "This file is too large.");
    }
    const inFile = readCookbookFile(file);
    const here = await this.store.listRecipes(cookbookId);
    const known = new Map(
      here.map(({ id, content }) => [fingerprint(content), id]),
    );
    const scans: FileToRestore[] = [];
    const added: Recipe[] = [];
    for (const { content, photo, scans: paths } of inFile) {
      const print = fingerprint(content);
      let recipeId = known.get(print);
      if (!recipeId) {
        const recipe = this.newRecipe(person, cookbookId, content);
        added.push(recipe);
        recipeId = recipe.id;
        known.set(print, recipeId);
      }
      if (photo) scans.push({ recipeId, path: photo, isPhoto: true });
      for (const path of paths) {
        scans.push({ recipeId, path, isPhoto: false });
      }
    }
    if (added.length > 0) await this.addAll(cookbookId, added);
    const skipped = inFile.length - added.length;
    return { added: added.length, skipped, scans };
  }

  /**
   * Adds recipes if the cookbook has room (BOOK-16). Two requests at the same
   * moment can end up slightly over the limit, which does no harm.
   */
  private async addAll(cookbookId: string, recipes: Recipe[]): Promise<void> {
    const count = await this.store.countRecipes(cookbookId);
    if (count + recipes.length > MAX_RECIPES) {
      throw new AppError(
        "limit-reached",
        `Nothing was added, because this cookbook would be too full. It can hold ${MAX_RECIPES.toLocaleString("en")} recipes, counting deleted ones that can still be restored.`,
      );
    }
    await this.store.addRecipes(recipes);
  }

  private async listByTitle(cookbookId: string): Promise<Recipe[]> {
    const recipes = await this.store.listRecipes(cookbookId);
    return recipes.sort((a, b) =>
      a.content.title.localeCompare(b.content.title),
    );
  }

  /** Done when a cookbook is used, so that no scheduler is needed. */
  private clearDeleted(cookbookId: string): Promise<void> {
    const before = new Date(this.now().getTime() - KEEP_DELETED_MS);
    return this.store.clearDeletedRecipes(cookbookId, before);
  }

  private newRecipe(
    person: Person,
    cookbookId: string,
    content: RecipeContent,
  ): Recipe {
    const now = this.now();
    return {
      id: randomUUID(),
      cookbookId,
      content,
      scans: [],
      photo: null,
      addedBy: person.id,
      addedAt: now,
      changedBy: person.id,
      changedAt: now,
      version: 1,
      deletedAt: null,
      copiedFrom: null,
    };
  }
}

function noSuchRecipe(): AppError {
  return new AppError(
    "not-found",
    "This recipe is not here. It may have been deleted.",
  );
}
