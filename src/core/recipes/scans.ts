import { createHash, randomUUID } from "node:crypto";
import { requireCookbook, requireShareLink, requireSignedIn } from "../access";
import type { Person } from "../accounts/person";
import { AppError } from "../errors";
import type { DataStore } from "../ports/data-store";
import type { ScanStore } from "../ports/scan-store";
import type { Recipe } from "./recipe";
import {
  MAX_PHOTO_BYTES,
  MAX_SCANS,
  MAX_SMALL_PHOTO_BYTES,
  readPhoto,
  readScan,
  type ScanType,
} from "./scan";

const DAY_MS = 24 * 60 * 60_000;

/** The most scans one person can add in a day (BOOK-17). */
const MAX_PER_DAY = 1_000;

/** How long a new file may be without a recipe, while it is being added. */
const KEEP_UNUSED_MS = 60 * 60_000;

/** A scan that someone may see. */
export interface OpenScan {
  type: ScanType;
  /** Fetches the file, which can wait until it is needed. */
  read: () => Promise<Uint8Array>;
}

/** Scans of the originals, and photos of the dish. Each method first asks the access rule. */
export class Scans {
  /** @param now - can be replaced in tests */
  constructor(
    private readonly store: DataStore,
    private readonly files: ScanStore,
    private readonly now: () => Date = () => new Date(),
  ) {}

  /**
   * Adds a photo or PDF of the original to a recipe (BOOK-6). One that the
   * recipe has already is not added again, so restoring twice does no harm.
   *
   * @throws AppError if the file cannot be used, there are too many, or the
   * person may not change this recipe
   */
  async add(
    actor: Person | null,
    recipe: { cookbookId: string; id: string },
    upload: Uint8Array,
  ): Promise<void> {
    const person = requireSignedIn(actor);
    const { cookbookId, id: recipeId } = recipe;
    const { scans } = await this.findRecipe(person, cookbookId, recipeId);
    const { type, file } = readScan(upload);
    const hash = hashOf(file);
    if (scans.some((scan) => scan.hash === hash)) return;
    if (scans.length >= MAX_SCANS) {
      throw new AppError(
        "limit-reached",
        `A recipe can have ${MAX_SCANS} scans at most.`,
      );
    }
    const now = this.now();
    await this.countUpload(person, now);
    const id = await this.keep(type, file, now);
    if (!(await this.store.attachScan(cookbookId, recipeId, id))) {
      throw noSuchRecipe();
    }
  }

  /**
   * Takes a scan from a recipe. Copies of the recipe keep it.
   *
   * @throws AppError if there is no such scan the person may remove
   */
  async remove(
    actor: Person | null,
    recipe: { cookbookId: string; id: string },
    scanId: string,
  ): Promise<void> {
    await requireCookbook(this.store, actor, recipe.cookbookId);
    if (!(await this.store.detachScan(recipe.cookbookId, recipe.id, scanId))) {
      throw noSuchScan();
    }
  }

  /**
   * Gives a recipe a photo of the dish (BOOK-11), in place of any it had.
   *
   * @param upload - the photo, and a small copy of it for lists
   * @param onlyIfNone - to leave a recipe alone that has one, when restoring
   * @throws AppError if the photo cannot be used, there were too many today,
   * or the person may not change this recipe
   */
  async setPhoto(
    actor: Person | null,
    recipe: { cookbookId: string; id: string },
    upload: { photo: Uint8Array; small: Uint8Array },
    onlyIfNone = false,
  ): Promise<void> {
    const person = requireSignedIn(actor);
    const { cookbookId, id: recipeId } = recipe;
    const found = await this.findRecipe(person, cookbookId, recipeId);
    if (onlyIfNone && found.photo) return;
    const photo = readPhoto(upload.photo, MAX_PHOTO_BYTES);
    const small = readPhoto(upload.small, MAX_SMALL_PHOTO_BYTES);
    const now = this.now();
    await this.countUpload(person, now);
    const id = await this.keep("image/jpeg", photo, now);
    const smallId = await this.keep("image/jpeg", small, now);
    if (!(await this.store.setPhoto(cookbookId, recipeId, { id, smallId }))) {
      throw noSuchRecipe();
    }
  }

  /**
   * Takes the photo of the dish away. Copies of the recipe keep it.
   *
   * @throws AppError if there is no such recipe the person may change
   */
  async removePhoto(
    actor: Person | null,
    recipe: { cookbookId: string; id: string },
  ): Promise<void> {
    await requireCookbook(this.store, actor, recipe.cookbookId);
    if (!(await this.store.setPhoto(recipe.cookbookId, recipe.id, null))) {
      throw noSuchRecipe();
    }
  }

  /**
   * Opens a scan or the photo of the dish.
   *
   * @throws AppError if there is no such file the person may see
   */
  async open(
    actor: Person | null,
    recipe: { cookbookId: string; id: string },
    scanId: string,
  ): Promise<OpenScan> {
    return this.openFrom(
      await this.findRecipe(actor, recipe.cookbookId, recipe.id),
      scanId,
    );
  }

  /**
   * Opens a file for a guest: the photo of the dish, or a scan if the link
   * shows them (SHR-8).
   *
   * @throws AppError of the kind `not-found` if the link does not show it
   */
  async openShared(
    secret: string,
    recipeId: string,
    scanId: string,
  ): Promise<OpenScan> {
    const link = await requireShareLink(this.store, secret, recipeId);
    const recipe = await this.store.findRecipe(link.cookbookId, recipeId);
    if (!recipe) throw noSuchRecipe();
    const scans = link.showsScans ? recipe.scans : [];
    return this.openFrom({ ...recipe, scans }, scanId);
  }

  /**
   * Deletes the files that no recipe uses any more, for good. Done when the
   * site is used, so that no scheduler is needed. What fails is tried again
   * the next time.
   */
  async clean(): Promise<void> {
    const before = new Date(this.now().getTime() - KEEP_UNUSED_MS);
    const ids = await this.store.discardUnusedScans(before);
    if (ids.length === 0) return;
    await this.files.delete(ids);
    await this.store.forgetDiscardedScans(ids);
  }

  private async findRecipe(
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
   * Keeps a file that no recipe has yet. It is written down first, so that
   * `clean` finds it if anything fails after this.
   *
   * @returns its id
   */
  private async keep(
    type: ScanType,
    file: Uint8Array,
    addedAt: Date,
  ): Promise<string> {
    const id = randomUUID();
    await this.store.addScan({ id, type, addedAt, hash: hashOf(file) });
    await this.files.save(id, file);
    return id;
  }

  private openFrom({ scans, photo }: Recipe, scanId: string): OpenScan {
    const isPhoto = scanId === photo?.id || scanId === photo?.smallId;
    const type = isPhoto
      ? "image/jpeg"
      : scans.find(({ id }) => id === scanId)?.type;
    if (!type) throw noSuchScan();
    const read = async () => {
      const file = await this.files.read(scanId);
      if (!file) throw noSuchScan();
      return file;
    };
    return { type, read };
  }

  private async countUpload({ id }: Person, now: Date): Promise<void> {
    const tomorrow = new Date(now.getTime() + DAY_MS);
    const count = await this.store.countUp(`scans:${id}`, now, tomorrow);
    if (count > MAX_PER_DAY) {
      throw new AppError(
        "limit-reached",
        `You can add ${MAX_PER_DAY.toLocaleString("en")} scans a day. Please go on tomorrow.`,
      );
    }
  }
}

function hashOf(file: Uint8Array): string {
  return createHash("sha256").update(file).digest("hex");
}

function noSuchRecipe(): AppError {
  return new AppError(
    "not-found",
    "This recipe is not here. It may have been deleted.",
  );
}

function noSuchScan(): AppError {
  return new AppError(
    "not-found",
    "This scan is not here. It may have been removed.",
  );
}
