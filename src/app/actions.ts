"use server";

import { revalidatePath } from "next/cache";
import { openSite } from "../config/site";
import { requireSignedIn } from "../core/access";
import { AppError } from "../core/errors";
import { recipeFormSchema, type RecipeForm } from "../core/recipes/recipe-form";
import type { Scans } from "../core/recipes/scans";
import type { FormState } from "../ui/form-state";
import { cleanScansAfterwards } from "./clean-scans";
import { field, runForm } from "./run-form";
import {
  forgetSession,
  getAddress,
  getPerson,
  getSessionSecret,
  keepSession,
} from "./visitor";

// Anyone can call these directly, whatever the pages show. The rules in
// `core/` decide whether the person may.

export async function setUp(_: FormState, form: FormData): Promise<FormState> {
  return runForm("set-up", form, async () => {
    const { accounts } = await openSite();
    const code = field(form, "code");
    await keepSession(await accounts.setUp(code, newAccount(form)));
    return { goTo: "/" };
  });
}

export async function join(_: FormState, form: FormData): Promise<FormState> {
  return runForm("join", form, async () => {
    const { accounts, families } = await openSite();
    const secret = field(form, "secret");
    const invitation = await families.findInvitation(secret);
    await keepSession(await accounts.join(secret, newAccount(form)));
    return { goTo: invitation?.family ? "/families" : "/" };
  });
}

export async function signIn(_: FormState, form: FormData): Promise<FormState> {
  return runForm("sign-in", form, async () => {
    const { accounts } = await openSite();
    const session = await accounts.signIn(
      field(form, "email"),
      field(form, "password"),
      await getAddress(),
    );
    await keepSession(session);
    const invitation = field(form, "invitation");
    return {
      goTo: invitation ? `/join/${encodeURIComponent(invitation)}` : "/",
    };
  });
}

export async function signOut(form: FormData): Promise<FormState> {
  return runForm("sign-out", form, async () => {
    const { accounts } = await openSite();
    const secret = await getSessionSecret();
    if (secret) await accounts.signOut(secret);
    await forgetSession();
    return { goTo: "/sign-in" };
  });
}

export async function signOutOthers(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  return runForm("sign-out-others", form, async () => {
    const { accounts } = await openSite();
    const secret = (await getSessionSecret()) ?? "";
    await accounts.signOutOthers(await getPerson(), secret);
    return { done: "Your other devices are signed out." };
  });
}

export async function resetPassword(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  return runForm("reset-password", form, async () => {
    const { accounts } = await openSite();
    const secret = field(form, "secret");
    const password = field(form, "newPassword");
    const { email } = await accounts.resetPassword(secret, password);
    await keepSession(await accounts.signIn(email, password, null));
    return { goTo: "/" };
  });
}

export async function changePassword(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  return runForm("change-password", form, async () => {
    const { accounts } = await openSite();
    const person = requireSignedIn(await getPerson());
    const password = field(form, "newPassword");
    await accounts.changePassword(person, field(form, "password"), password);
    await keepSession(await accounts.signIn(person.email, password, null));
    return {
      done: "Your password is changed. Any other devices are signed out.",
    };
  });
}

export async function deleteOwnAccount(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  return runForm("delete-own-account", form, async () => {
    const { accounts } = await openSite();
    await accounts.deleteOwnAccount(await getPerson(), field(form, "password"));
    await forgetSession();
    cleanScansAfterwards();
    return { goTo: "/sign-in" };
  });
}

export async function invite(_: FormState, form: FormData): Promise<FormState> {
  return runForm("invite", form, async () => {
    const { accounts, settings } = await openSite();
    const { secret } = await accounts.inviteToSite(await getPerson());
    return {
      done: "Send this link to one person. It works once, for 7 days, and is not shown again.",
      link: `${settings.siteUrl}/join/${secret}`,
    };
  });
}

export async function createResetLink(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  return runForm("create-reset-link", form, async () => {
    const { accounts, settings } = await openSite();
    const personId = field(form, "personId");
    const { secret } = await accounts.createResetLink(
      await getPerson(),
      personId,
      field(form, "password"),
    );
    return {
      done: "Send this link to them privately. It works once, for 1 day, and is not shown again.",
      link: `${settings.siteUrl}/reset/${secret}`,
    };
  });
}

export async function removeAccount(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  return runForm("remove-account", form, async () => {
    const { accounts } = await openSite();
    await accounts.removeAccount(
      await getPerson(),
      field(form, "personId"),
      field(form, "password"),
    );
    cleanScansAfterwards();
    revalidatePath("/people");
    return { done: "The account is removed." };
  });
}

export async function addRecipe(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const result = await runForm("add-recipe", form, async () => {
    const { cookbooks } = await openSite();
    const person = await getPerson();
    const cookbookId = field(form, "cookbookId");
    const id = await cookbooks.addRecipe(person, cookbookId, recipe(form));
    return { goTo: `/cookbooks/${cookbookId}/recipes/${id}` };
  });
  return { ...result, typed: typedRecipe(form) };
}

export async function editRecipe(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const result = await runForm("edit-recipe", form, async () => {
    const { cookbooks } = await openSite();
    const edited = {
      cookbookId: field(form, "cookbookId"),
      id: field(form, "recipeId"),
      version: Number(field(form, "version")),
    };
    await cookbooks.editRecipe(await getPerson(), edited, recipe(form));
    return { goTo: `/cookbooks/${edited.cookbookId}/recipes/${edited.id}` };
  });
  return { ...result, typed: typedRecipe(form) };
}

export async function copyRecipe(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  return runForm("copy-recipe", form, async () => {
    const { cookbooks } = await openSite();
    const from = {
      cookbookId: field(form, "cookbookId"),
      id: field(form, "recipeId"),
    };
    const to = field(form, "toCookbookId");
    const id = await cookbooks.copyRecipe(await getPerson(), from, to);
    return { goTo: `/cookbooks/${to}/recipes/${id}` };
  });
}

export async function deleteRecipe(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  return runForm("delete-recipe", form, async () => {
    const { cookbooks } = await openSite();
    const cookbookId = field(form, "cookbookId");
    const recipeId = field(form, "recipeId");
    await cookbooks.deleteRecipe(await getPerson(), cookbookId, recipeId);
    return { goTo: `/cookbooks/${cookbookId}/deleted` };
  });
}

export async function shareByLink(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  return runForm("share-by-link", form, async () => {
    const { sharing } = await openSite();
    const cookbookId = field(form, "cookbookId");
    const recipeId = sharedRecipe(form);
    await sharing.share(await getPerson(), cookbookId, recipeId);
    revalidatePath(`/cookbooks/${cookbookId}`, "layout");
    return {};
  });
}

export async function showScansToGuests(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  return runForm("show-scans-to-guests", form, async () => {
    const { sharing } = await openSite();
    const cookbookId = field(form, "cookbookId");
    const link = { cookbookId, recipeId: sharedRecipe(form) };
    const shows = field(form, "shows") === "yes";
    await sharing.showScans(await getPerson(), link, shows);
    revalidatePath(`/cookbooks/${cookbookId}`, "layout");
    return {};
  });
}

export async function addScan(form: FormData): Promise<FormState> {
  return runForm("add-scan", form, async () => {
    // Asked first, so that a stranger's file is not even read.
    const person = requireSignedIn(await getPerson());
    const scans = await openScans();
    await scans.add(person, recipeOf(form), await readUpload(form, "file"));
    revalidatePath(`/cookbooks/${field(form, "cookbookId")}`, "layout");
    return {};
  });
}

export async function removeScan(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  return runForm("remove-scan", form, async () => {
    const scans = await openScans();
    const recipe = recipeOf(form);
    await scans.remove(await getPerson(), recipe, field(form, "scanId"));
    cleanScansAfterwards();
    revalidatePath(`/cookbooks/${recipe.cookbookId}`, "layout");
    return {};
  });
}

export async function savePhoto(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  return runForm("save-photo", form, async () => {
    // Asked first, so that a stranger's file is not even read.
    const person = requireSignedIn(await getPerson());
    const scans = await openScans();
    const recipe = recipeOf(form);
    const upload = {
      photo: await readUpload(form, "photo"),
      small: await readUpload(form, "small"),
    };
    const isRestoring = field(form, "restoring") === "yes";
    await scans.setPhoto(person, recipe, upload, isRestoring);
    revalidatePath(`/cookbooks/${recipe.cookbookId}`, "layout");
    if (isRestoring) return {};
    cleanScansAfterwards();
    return { goTo: `/cookbooks/${recipe.cookbookId}/recipes/${recipe.id}` };
  });
}

export async function removePhoto(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  return runForm("remove-photo", form, async () => {
    const scans = await openScans();
    const recipe = recipeOf(form);
    await scans.removePhoto(await getPerson(), recipe);
    cleanScansAfterwards();
    revalidatePath(`/cookbooks/${recipe.cookbookId}`, "layout");
    return { goTo: `/cookbooks/${recipe.cookbookId}/recipes/${recipe.id}` };
  });
}

export async function stopSharing(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  return runForm("stop-sharing", form, async () => {
    const { sharing } = await openSite();
    const cookbookId = field(form, "cookbookId");
    const recipeId = sharedRecipe(form);
    await sharing.stop(await getPerson(), cookbookId, recipeId);
    revalidatePath(`/cookbooks/${cookbookId}`, "layout");
    return {};
  });
}

export async function restoreRecipe(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  return runForm("restore-recipe", form, async () => {
    const { cookbooks } = await openSite();
    const cookbookId = field(form, "cookbookId");
    const recipeId = field(form, "recipeId");
    await cookbooks.restoreRecipe(await getPerson(), cookbookId, recipeId);
    return { goTo: `/cookbooks/${cookbookId}/recipes/${recipeId}` };
  });
}

export async function restoreCookbook(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  return runForm("restore-cookbook", form, async () => {
    // Asked first, so that a stranger's file is not even read.
    const person = requireSignedIn(await getPerson());
    const { cookbooks, scans: keeper } = await openSite();
    const file = form.get("file");
    const text = file instanceof File ? await file.text() : "";
    const { added, skipped, scans } = await cookbooks.restore(
      person,
      field(form, "cookbookId"),
      text,
    );
    const done = `Recipes added: ${added}. Already here: ${skipped}.`;
    if (keeper) return { done, scans };
    return {
      done:
        scans.length > 0
          ? `${done} This site has no place for photos and PDFs, so they were left out.`
          : done,
    };
  });
}

export async function startFamily(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  return runForm("start-family", form, async () => {
    const { families } = await openSite();
    const id = await families.start(await getPerson(), field(form, "name"));
    return { goTo: `/families/${id}` };
  });
}

export async function joinFamily(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  return runForm("join-family", form, async () => {
    const { families } = await openSite();
    await families.join(await getPerson(), field(form, "secret"));
    return { goTo: "/families" };
  });
}

export async function inviteToFamily(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  return runForm("invite-to-family", form, async () => {
    const { families, settings } = await openSite();
    const familyId = field(form, "familyId");
    const { secret } = await families.invite(await getPerson(), familyId);
    return {
      done: "Send this link to one person. It works once, for 7 days, and is not shown again.",
      link: `${settings.siteUrl}/join/${secret}`,
    };
  });
}

export async function setFamilyRole(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  return runForm("set-family-role", form, async () => {
    const { families } = await openSite();
    const familyId = field(form, "familyId");
    const personId = field(form, "personId");
    const role = field(form, "role") === "owner" ? "owner" : "member";
    await families.setRole(await getPerson(), familyId, { personId, role });
    revalidatePath(`/families/${familyId}`);
    return {};
  });
}

export async function removeFamilyMember(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  return runForm("remove-family-member", form, async () => {
    const { families } = await openSite();
    const familyId = field(form, "familyId");
    const personId = field(form, "personId");
    await families.removeMember(await getPerson(), familyId, personId);
    revalidatePath(`/families/${familyId}`);
    return {};
  });
}

export async function leaveFamily(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  return runForm("leave-family", form, async () => {
    const { families } = await openSite();
    await families.leave(await getPerson(), field(form, "familyId"));
    return { goTo: "/families" };
  });
}

export async function deleteFamily(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  return runForm("delete-family", form, async () => {
    const { families } = await openSite();
    const familyId = field(form, "familyId");
    await families.delete(await getPerson(), familyId, field(form, "name"));
    cleanScansAfterwards();
    return { goTo: "/families" };
  });
}

async function openScans(): Promise<Scans> {
  const { scans } = await openSite();
  if (scans) return scans;
  throw new AppError("not-found", "This site does not keep scans.");
}

/** A missing file is the same as an empty one. */
async function readUpload(form: FormData, name: string): Promise<Uint8Array> {
  const file = form.get(name);
  return file instanceof File ? file.bytes() : new Uint8Array();
}

function recipeOf(form: FormData): { cookbookId: string; id: string } {
  return { cookbookId: field(form, "cookbookId"), id: field(form, "recipeId") };
}

/**
 * Reads what a link is for: one recipe, or `null` for the whole cookbook. That
 * has to be asked for, so that a missing field cannot share more than was meant.
 */
function sharedRecipe(form: FormData): string | null {
  return field(form, "whole") === "yes" ? null : field(form, "recipeId");
}

function recipe(form: FormData): RecipeForm {
  const names = Object.keys(recipeFormSchema.shape);
  return Object.fromEntries(
    names.map((name) => [name, field(form, name)]),
  ) as RecipeForm;
}

/** For someone whose browser runs no scripts, which would keep it. */
function typedRecipe(form: FormData): Record<string, string> {
  // With the version they began with, so that they cannot overwrite an edit
  // that someone else saves in the meantime.
  return { ...recipe(form), version: field(form, "version") };
}

function newAccount(form: FormData) {
  return {
    name: field(form, "name"),
    email: field(form, "email"),
    password: field(form, "newPassword"),
  };
}
