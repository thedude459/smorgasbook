import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { openSite } from "../../../../../config/site";
import { BackLink } from "../../../../../ui/back-link";
import { PrintButton } from "../../../../../ui/print-button";
import { QrCode } from "../../../../../ui/qr-code";
import { forPage, getSignedIn } from "../../../../visitor";
import { findRecipe } from "../../recipes/[recipeId]/find-recipe";

export const metadata: Metadata = { title: "QR code" };

/** A share link to print, for the whole cookbook or for `?recipe=…`. */
export default async function QrCodePage({
  params,
  searchParams,
}: PageProps<"/cookbooks/[cookbookId]/sharing/qr-code">) {
  const { cookbookId } = await params;
  const { recipe } = await searchParams;
  const { name, secret, back } =
    typeof recipe === "string"
      ? await findShared(cookbookId, recipe)
      : await findWhole(cookbookId);
  if (!secret) notFound();
  const { settings } = await openSite();
  return (
    <>
      <BackLink href={back}>Back</BackLink>
      <h1>{name}</h1>
      <p>Point a phone’s camera at this code to read it. No account needed.</p>
      <QrCode
        link={`${settings.siteUrl}/shared/${secret}`}
        label={`QR code that opens ${name}`}
      />
      <p className="actions">
        <PrintButton>Print this page</PrintButton>
      </p>
      <p className="note">
        It stops working when you turn off the link, also on paper.
      </p>
    </>
  );
}

async function findShared(cookbookId: string, recipeId: string) {
  const { recipe } = await findRecipe(cookbookId, recipeId);
  const person = await getSignedIn();
  const { sharing } = await openSite();
  return {
    name: recipe.content.title,
    secret: await forPage(() =>
      sharing.findSecret(person, cookbookId, recipeId),
    ),
    back: `/cookbooks/${cookbookId}/recipes/${recipeId}/sharing`,
  };
}

async function findWhole(cookbookId: string) {
  const person = await getSignedIn();
  const { sharing } = await openSite();
  const { cookbook, secret } = await forPage(() =>
    sharing.list(person, cookbookId),
  );
  return {
    name: cookbook.name,
    secret,
    back: `/cookbooks/${cookbookId}/sharing`,
  };
}
