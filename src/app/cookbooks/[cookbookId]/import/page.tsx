import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  describeReader,
  type ReaderDescription,
} from "../../../../config/describe-reader";
import { openSite } from "../../../../config/site";
import { MAX_PAGES } from "../../../../core/recipes/import-limits";
import { MAX_SCAN_BYTES } from "../../../../core/recipes/scan";
import { BackLink } from "../../../../ui/back-link";
import { forPage, getSignedIn } from "../../../visitor";
import { ChoosePhotos } from "./choose-photos";

export const metadata: Metadata = { title: "Start from an old card" };

/** The photos are read after the answer, which can take minutes (QUA-5). */
export const maxDuration = 300;

export default async function ImportPage({
  params,
}: PageProps<"/cookbooks/[cookbookId]/import">) {
  const person = await getSignedIn();
  const { cookbookId } = await params;
  const { cookbooks, imports, settings } = await openSite();
  const { cookbook } = await forPage(() => cookbooks.open(person, cookbookId));
  if (!imports) notFound();
  const all = await cookbooks.list(person);
  const reader = settings.reader && describeReader(settings.reader);
  return (
    <>
      <BackLink href={`/cookbooks/${cookbookId}`}>
        Back to the cookbook
      </BackLink>
      <h1>{reader ? "Read an old card" : "Start from an old card"}</h1>
      <p>
        {reader
          ? "Take a photo, or choose photos and PDFs you have. We write down what they say, and you check it."
          : "Take a photo, or choose photos and PDFs you have. Then write the recipe with the card in front of you."}
      </p>
      <ChoosePhotos
        canRead={reader !== null}
        maxPages={MAX_PAGES}
        maxBytes={MAX_SCAN_BYTES}
        note={reader && <WhoReads {...reader} />}
      >
        {all.length > 1 ? (
          <fieldset className="options">
            <legend>Where does it go?</legend>
            {all.map(({ id, name }) => (
              <label key={id}>
                <input
                  type="radio"
                  name="cookbookId"
                  value={id}
                  defaultChecked={id === cookbook.id}
                />
                <span>{name}</span>
              </label>
            ))}
          </fieldset>
        ) : (
          <input type="hidden" name="cookbookId" value={cookbook.id} />
        )}
      </ChoosePhotos>
    </>
  );
}

/** Says where the photos go, before they are sent. */
function WhoReads({ service, mayTrain }: ReaderDescription) {
  if (service === null) {
    return "The photos are read on your host's own computers, and sent to nobody else.";
  }
  return (
    <>
      To read them, this site sends the photos to {service}
      {mayTrain && ", which may use them to train AI models"}.
    </>
  );
}
