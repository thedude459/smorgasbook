import { randomUUID } from "node:crypto";
import { requireCookbook, requireImport, requireSignedIn } from "../access";
import type { Person } from "../accounts/person";
import { AppError, isAppError } from "../errors";
import { parse } from "../parse";
import type { DataStore } from "../ports/data-store";
import type { RecipeReader } from "../ports/recipe-reader";
import type { ScanStore } from "../ports/scan-store";
import type { Cookbook } from "./cookbook";
import { settleDoubts, type DoubtAnswers } from "./doubt";
import type { Import, ImportProgress } from "./import";
import { MAX_IMPORT_BYTES, MAX_PAGES } from "./import-limits";
import { joinFound } from "./join-found";
import { newRecipe, requireRoom } from "./new-recipe";
import { readRecipes } from "./read-recipes";
import { recipeContentSchema } from "./recipe";
import { recipeFormSchema, type RecipeForm } from "./recipe-form";
import { readScan } from "./scan";
import { ScanFiles, type OpenScan } from "./scan-files";
import { toProgress } from "./to-progress";

const HOUR_MS = 60 * 60_000;
const DAY_MS = 24 * HOUR_MS;

/** The most imports that can wait for one person, so that none pile up. */
const MAX_WAITING = 50;

/** Time to write down the answer, after which the reading was cut short. */
const GRACE_MS = 20_000;

/** Which import, and the cookbook its address names. */
export interface ImportRef {
  cookbookId: string;
  id: string;
}

/** An import that someone may see, with where its recipes will go. */
export interface OpenImport {
  cookbook: Cookbook;
  found: Import;
}

/** How a site reads photos. */
export interface ReadingRules {
  /** `null` if no AI model reads them. People write them down (IMP-9). */
  reader: RecipeReader | null;
  /** How often each person may have photos read (HOST-8). */
  perDay: number;
  timeLimitMs: number;
}

/**
 * Turns photos of old cards into recipes. What was read waits here until the
 * person has checked it (IMP-7). Each method first asks the access rule.
 */
export class Imports {
  private readonly files: ScanFiles;

  /** @param now - can be replaced in tests */
  constructor(
    private readonly store: DataStore,
    files: ScanStore,
    private readonly rules: ReadingRules,
    private readonly now: () => Date = () => new Date(),
  ) {
    this.files = new ScanFiles(store, files);
  }

  /** Whether an AI model can read photos here. */
  get canRead(): boolean {
    return this.rules.reader !== null;
  }

  /**
   * Begins an import for a cookbook the person can add to (IMP-10).
   *
   * @returns its id
   */
  async start(actor: Person | null, cookbookId: string): Promise<string> {
    const person = requireSignedIn(actor);
    await requireCookbook(this.store, person, cookbookId);
    let waiting = 0;
    for (const each of await this.store.listImports(person.id)) {
      // Left over from a connection that was lost before the first photo
      const isLeftOver =
        each.pages.length === 0 && +this.now() - +each.addedAt > HOUR_MS;
      if (isLeftOver) await this.store.removeImport(each.id);
      else waiting += 1;
    }
    if (waiting >= MAX_WAITING) {
      throw new AppError(
        "limit-reached",
        `You have ${MAX_WAITING} cards waiting to be checked. Please finish or remove some of them first.`,
      );
    }
    const id = randomUUID();
    await this.store.addImport({
      id,
      cookbookId,
      addedBy: person.id,
      addedAt: this.now(),
      progress: { kind: "adding" },
      version: 1,
    });
    return id;
  }

  /**
   * Gives an import a photo, in place of any it had there (IMP-1, IMP-3).
   *
   * @param position - counted from 0
   * @throws AppError if it is not a photo, or there is no room for it
   */
  async setPage(
    actor: Person | null,
    ref: ImportRef,
    position: number,
    upload: Uint8Array,
  ): Promise<void> {
    const { person, found } = await requireImport(this.store, actor, ref);
    requireNothingFound(found, this.now());
    if (!(position >= 0 && position < MAX_PAGES && position % 1 === 0)) {
      throw new AppError(
        "limit-reached",
        `You can add ${MAX_PAGES} photos at a time.`,
      );
    }
    // Without a gap, as the pages are counted by their place.
    if (position > found.pages.length) throw changedMeanwhile();
    const { type, file } = readScan(upload);
    if (type !== "image/jpeg") {
      throw new AppError(
        "invalid-input",
        "The pages of a PDF have to be pictures here. Please reload the page and choose it again.",
      );
    }
    const now = this.now();
    await this.files.countUpload(person, now);
    const scanId = await this.files.keep(type, file, now);
    if (!(await this.store.setImportPage(found.id, position, scanId))) {
      throw changedMeanwhile();
    }
  }

  /**
   * Begins to read the photos with the AI model.
   *
   * @param pageCount - how many photos the person chose. Any after that are
   * from an earlier try, and are let go.
   * @returns the reading itself, which can go on after the person has an
   * answer. It throws only for a bug, after writing down that it failed.
   * @throws AppError if there is no model, or too many were read today
   */
  async read(
    actor: Person | null,
    ref: ImportRef,
    pageCount?: number,
  ): Promise<() => Promise<void>> {
    const { reader, timeLimitMs } = this.rules;
    if (!reader) {
      throw new AppError("not-found", "This site has no AI model.");
    }
    const { person, found } = await requireImport(this.store, actor, ref);
    const now = this.now();
    requireNothingFound(found, now);
    const pages = requirePages(found, pageCount);
    await this.countReading(person, now);
    const until = new Date(now.getTime() + timeLimitMs + GRACE_MS);
    const reading = await this.change({
      ...found,
      pages,
      progress: { kind: "reading", until: until.toISOString() },
    });
    return () => this.finishReading(reader, reading);
  }

  /** Skips the AI model, to write the recipe beside its photos (IMP-9). */
  async writeByHand(
    actor: Person | null,
    ref: ImportRef,
    pageCount?: number,
  ): Promise<void> {
    const { found } = await requireImport(this.store, actor, ref);
    requireNothingFound(found, this.now());
    const pages = requirePages(found, pageCount);
    const content = recipeContentSchema.parse({ title: "", language: "en" });
    const scanIds = pages.map(({ id }) => id);
    await this.change({
      ...found,
      pages,
      progress: {
        kind: "read",
        recipes: [{ id: randomUUID(), content, scanIds, isSaved: false }],
        unreadable: [],
      },
    });
  }

  /** Opens an import, which shows as failed if its reading was cut short. */
  async open(actor: Person | null, ref: ImportRef): Promise<OpenImport> {
    const { cookbook, found } = await requireImport(this.store, actor, ref);
    return { cookbook, found: { ...found, progress: this.progressOf(found) } };
  }

  /** Lists what waits for this person in a cookbook, the oldest first. */
  async listWaiting(
    actor: Person | null,
    cookbookId: string,
  ): Promise<Import[]> {
    const person = requireSignedIn(actor);
    await requireCookbook(this.store, person, cookbookId);
    const all = await this.store.listImports(person.id);
    return all
      .filter((each) => each.cookbookId === cookbookId)
      .filter(({ pages, progress }) => pages.length > 0 && !isDone(progress))
      .map((each) => ({ ...each, progress: this.progressOf(each) }))
      .sort((a, b) => a.addedAt.getTime() - b.addedAt.getTime());
  }

  /** @throws AppError if there is no such photo the person may see */
  async openPage(
    actor: Person | null,
    ref: ImportRef,
    scanId: string,
  ): Promise<OpenScan> {
    const { found } = await requireImport(this.store, actor, ref);
    const page = found.pages.find(({ id }) => id === scanId);
    return this.files.open(scanId, page?.type);
  }

  /**
   * Saves a recipe as the person checked it, with the photos it was on.
   *
   * @param checked - the form, with the answers about the readings that were in doubt. Those without an
   * answer stay marked (IMP-6).
   * @returns whether others from the same photos still wait
   * @throws AppError if the form is not valid or the cookbook is full
   */
  async save(
    actor: Person | null,
    ref: ImportRef,
    foundId: string,
    { form, answers }: { form: RecipeForm; answers: DoubtAnswers },
  ): Promise<{ othersWait: boolean }> {
    const { person, found } = await requireImport(this.store, actor, ref);
    const { progress, recipe } = findUnsaved(found, foundId);
    const typed = { ...parse(recipeFormSchema, form), tags: [], unsure: [] };
    await requireRoom(this.store, found.cookbookId, 1);
    const content = settleDoubts(typed, recipe.content.unsure, answers);
    const saved = {
      ...newRecipe(person, found.cookbookId, content, this.now()),
      id: recipe.id,
      scans: found.pages.filter(({ id }) => recipe.scanIds.includes(id)),
    };
    const recipes = progress.recipes.map((each) =>
      each === recipe ? { ...each, isSaved: true } : each,
    );
    const after = { ...found, progress: { ...progress, recipes } };
    if (!(await this.store.changeImport(after, saved))) {
      throw changedMeanwhile();
    }
    const othersWait = !isDone(after.progress);
    if (!othersWait) await this.store.removeImport(found.id);
    return { othersWait };
  }

  /** Puts recipes together that are really one, such as both sides of a card. */
  async join(
    actor: Person | null,
    ref: ImportRef,
    foundIds: readonly string[],
  ): Promise<void> {
    const { found } = await requireImport(this.store, actor, ref);
    const ids = [...new Set(foundIds)];
    if (ids.length < 2) {
      throw new AppError("invalid-input", "Choose two or more of them.");
    }
    const { progress } = findUnsaved(found, ids[0]!);
    const chosen = progress.recipes.filter(({ id }) => ids.includes(id));
    const [first, ...others] = chosen.map(
      ({ id }) => findUnsaved(found, id).recipe,
    );
    const joined = others.reduce(joinFound, first!);
    const recipes = progress.recipes
      .filter((each) => each === first || !chosen.includes(each))
      .map((each) => (each === first ? joined : each));
    await this.change({ ...found, progress: { ...progress, recipes } });
  }

  /** Leaves out something that was read but is not wanted. */
  async leaveOut(
    actor: Person | null,
    ref: ImportRef,
    foundId: string,
  ): Promise<{ othersWait: boolean }> {
    const { found } = await requireImport(this.store, actor, ref);
    const { progress, recipe } = findUnsaved(found, foundId);
    const recipes = progress.recipes.filter((each) => each !== recipe);
    const othersWait = recipes.some(({ isSaved }) => !isSaved);
    if (othersWait) {
      await this.change({ ...found, progress: { ...progress, recipes } });
    } else {
      await this.store.removeImport(found.id);
    }
    return { othersWait };
  }

  /** Removes an import with its photos. Recipes saved from it stay. */
  async remove(actor: Person | null, ref: ImportRef): Promise<void> {
    const { found } = await requireImport(this.store, actor, ref);
    await this.store.removeImport(found.id);
  }

  private async finishReading(
    reader: RecipeReader,
    reading: Import,
  ): Promise<void> {
    let progress: ImportProgress;
    let bug: unknown;
    try {
      const signal = AbortSignal.timeout(this.rules.timeLimitMs);
      const files = await this.readFiles(reading);
      progress = toProgress(
        await readRecipes(reader, files, signal),
        reading.pages.map(({ id }) => id),
      );
    } catch (error) {
      if (!isAppError(error)) bug = error;
      const message = isAppError(error)
        ? error.message
        : "Something went wrong while reading. Please try again, or write the recipe yourself.";
      progress = { kind: "failed", message };
    }
    // Refused if the person has removed it meanwhile, which is fine.
    await this.store.changeImport({ ...reading, progress });
    if (bug) throw bug;
  }

  /** One at a time, because they are large and a store may be slow. */
  private async readFiles({ pages }: Import): Promise<Uint8Array[]> {
    const files: Uint8Array[] = [];
    let bytes = 0;
    for (const { id } of pages) {
      const file = await this.files.read(id);
      bytes += file.length;
      if (bytes > MAX_IMPORT_BYTES) {
        throw new AppError(
          "limit-reached",
          "These photos are too large together. Please read fewer at a time.",
        );
      }
      files.push(file);
    }
    return files;
  }

  private async countReading({ id }: Person, now: Date): Promise<void> {
    const { perDay } = this.rules;
    const tomorrow = new Date(now.getTime() + DAY_MS);
    const count = await this.store.countUp(`imports:${id}`, now, tomorrow);
    if (count > perDay) {
      throw new AppError(
        "limit-reached",
        `This site reads photos for you ${perDay} times a day. Go on tomorrow, or write the recipe yourself.`,
      );
    }
  }

  /** @returns the import as it is now */
  private async change(changed: Import): Promise<Import> {
    if (!(await this.store.changeImport(changed))) throw changedMeanwhile();
    return { ...changed, version: changed.version + 1 };
  }

  private progressOf({ progress }: Import): ImportProgress {
    if (!isCutShort(progress, this.now())) return progress;
    return {
      kind: "failed",
      message:
        "Reading took too long. Please try again, with fewer photos if there are many.",
    };
  }
}

/** Tells whether the server stopped while it was reading. */
function isCutShort(progress: ImportProgress, now: Date): boolean {
  return progress.kind === "reading" && new Date(progress.until) <= now;
}

function isDone(progress: ImportProgress): boolean {
  return (
    progress.kind === "read" &&
    progress.recipes.length > 0 &&
    progress.recipes.every(({ isSaved }) => isSaved)
  );
}

/** Requires that no work would be lost by reading again. */
function requireNothingFound({ progress }: Import, now: Date): void {
  const isBusy = progress.kind === "reading" && !isCutShort(progress, now);
  const hasFound = progress.kind === "read" && progress.recipes.length > 0;
  if (isBusy || hasFound) throw changedMeanwhile();
}

function requirePages({ pages }: Import, count = pages.length) {
  if (!(count >= 1 && count <= pages.length)) {
    throw new AppError("invalid-input", "Please choose a photo first.");
  }
  return pages.slice(0, count);
}

function findUnsaved({ progress }: Import, foundId: string) {
  const recipe =
    progress.kind === "read" &&
    progress.recipes.find(({ id, isSaved }) => id === foundId && !isSaved);
  if (progress.kind === "read" && recipe) return { progress, recipe };
  throw new AppError(
    "not-found",
    "This recipe is not here any more. It may be saved already.",
  );
}

function changedMeanwhile(): AppError {
  return new AppError(
    "changed-by-someone-else",
    "These photos were changed in another window. Please open them again from the cookbook.",
  );
}
