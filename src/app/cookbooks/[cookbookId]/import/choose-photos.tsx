"use client";

import { useRouter } from "next/navigation";
import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { MAX_IMPORT_BYTES } from "../../../../core/recipes/import-limits";
import { FormTokenField } from "../../../../ui/form-token";
import { useHasScripts } from "../../../../ui/use-has-scripts";
import {
  addImportPage,
  readImport,
  removeImport,
  startImport,
  writeImport,
} from "../../../import-actions";
import { PICTURES_AND_PDFS, preparePages } from "../../prepare-picture";

interface Photo {
  key: number;
  file: Blob;
}

/** What the server has already, so that a second try goes on from there. */
interface Sent {
  cookbookId: string;
  importId: string;
  /** The photo at each place. */
  photos: (Photo | undefined)[];
}

let lastKey = 0;

/**
 * Chooses photos and sends them, one at a time. If anything fails, they are
 * all still here (IMP-8).
 */
export function ChoosePhotos({
  canRead,
  maxPages,
  maxBytes,
  note,
  children,
}: {
  /** Whether an AI model can read them. */
  canRead: boolean;
  maxPages: number;
  /** For each photo, once it is made ready. */
  maxBytes: number;
  /** Who reads the photos. */
  note: ReactNode;
  children: ReactNode;
}) {
  const router = useRouter();
  const hasScripts = useHasScripts();
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [doing, setDoing] = useState("");
  const [error, setError] = useState("");
  const sent = useRef<Sent | null>(null);

  async function add(files: File[]): Promise<void> {
    setError("");
    setDoing("Getting the photos ready…");
    const added: Photo[] = [];
    for (const file of files) {
      const room = maxPages - photos.length - added.length;
      if (room === 0) {
        setError(`You can add ${maxPages} photos or pages at a time.`);
        break;
      }
      const pages = await preparePages(file, { maxBytes, maxPages: room });
      if (typeof pages === "string") setError(`${file.name}: ${pages}`);
      else for (const page of pages) added.push({ key: ++lastKey, file: page });
    }
    setPhotos((before) => [...before, ...added]);
    setDoing("");
  }

  async function send(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (doing) return;
    const { submitter } = event.nativeEvent as SubmitEvent;
    const isByHand = submitter?.getAttribute("value") === "hand" || !canRead;
    const form = new FormData(event.currentTarget);
    setError("");
    const problem = findProblem(photos);
    if (problem) {
      setError(problem);
      return;
    }
    try {
      await sendPhotos(photos, form, sent, setDoing);
      const { cookbookId, importId } = sent.current!;
      form.set("importId", importId);
      form.set("pages", String(photos.length));
      setDoing("One moment…");
      unwrap(await (isByHand ? writeImport : readImport)(form));
      router.push(`/cookbooks/${cookbookId}/imports/${importId}`);
    } catch (caught) {
      setError(
        caught instanceof Refusal
          ? caught.message
          : "The connection was lost. Your photos are still here. Please try again.",
      );
      setDoing("");
    }
  }

  return (
    <form onSubmit={(event) => void send(event)}>
      <FormTokenField />
      {photos.length > 0 && (
        <ol role="list" className="photos">
          {photos.map((photo, index) => (
            <li key={photo.key}>
              <Thumbnail file={photo.file} name={`Photo ${index + 1}`} />
              <button
                type="button"
                className="quiet"
                aria-label={`Remove photo ${index + 1}`}
                disabled={doing !== ""}
                onClick={() => setPhotos(photos.filter((p) => p !== photo))}
              >
                Remove
              </button>
            </li>
          ))}
        </ol>
      )}
      <p>
        <label className={`button choose${photos.length > 0 ? " quiet" : ""}`}>
          {photos.length > 0
            ? "+ Add another photo or PDF"
            : "Take or choose photos or PDFs"}
          <input
            multiple
            type="file"
            accept={PICTURES_AND_PDFS}
            disabled={!hasScripts || doing !== ""}
            onChange={(event) => {
              const files = [...(event.target.files ?? [])];
              event.target.value = "";
              void add(files);
            }}
          />
        </label>
      </p>
      <p className="note">
        Both sides of a card, a long recipe or several at once: put them all
        here. Up to {maxPages}.
      </p>
      {children}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <div role="status">{doing && <p>{doing}</p>}</div>
      <noscript>
        <p>Adding photos needs JavaScript, which is off in your browser.</p>
      </noscript>
      {photos.length > 0 && (
        <>
          <button aria-disabled={doing !== ""}>
            {canRead ? "Read it" : "Write it beside the card"}
          </button>
          {note && <p className="note">{note}</p>}
          {canRead && (
            <>
              <p className="note">
                Rather not? Then the photos stay here, and you write the recipe
                with the card beside you.
              </p>
              <button value="hand" className="quiet" aria-disabled={!!doing}>
                Write it yourself
              </button>
            </>
          )}
        </>
      )}
    </form>
  );
}

function findProblem(photos: Photo[]): string {
  if (photos.length === 0) return "Please choose a photo first.";
  const bytes = photos.reduce((sum, { file }) => sum + file.size, 0);
  return bytes > MAX_IMPORT_BYTES
    ? "These photos are too large together. Please send fewer at a time."
    : "";
}

/** Sends what the server does not have yet. */
async function sendPhotos(
  photos: Photo[],
  common: FormData,
  sent: { current: Sent | null },
  report: (doing: string) => void,
): Promise<void> {
  const cookbookId = String(common.get("cookbookId"));
  if (sent.current?.cookbookId !== cookbookId) {
    report("One moment…");
    const { importId } = unwrap(await startImport(common));
    const earlier = sent.current;
    sent.current = { cookbookId, importId: importId!, photos: [] };
    if (earlier) {
      const form = copy(common);
      form.set("cookbookId", earlier.cookbookId);
      form.set("importId", earlier.importId);
      await removeImport({}, form).catch(() => {});
    }
  }
  const { importId, photos: there } = sent.current;
  for (const [position, photo] of photos.entries()) {
    if (there[position] === photo) continue;
    report(`Sending photo ${position + 1} of ${photos.length}…`);
    const form = copy(common);
    form.set("importId", importId);
    form.set("position", String(position));
    form.set("file", photo.file);
    unwrap(await addImportPage(form));
    there[position] = photo;
  }
}

/** Something the server refused, with a message for the person. */
class Refusal extends Error {}

function unwrap<T extends { error?: string }>(result: T): T {
  if (result.error) throw new Refusal(result.error);
  return result;
}

function copy(form: FormData): FormData {
  const copied = new FormData();
  for (const [name, value] of form) copied.append(name, value);
  return copied;
}

/** Drawn, because our security policy allows pictures only from the site. */
function Thumbnail({ file, name }: { file: Blob; name: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let isGone = false;
    void createImageBitmap(file).then((picture) => {
      const box = canvas.current;
      if (box && !isGone) {
        const scale = 320 / Math.max(picture.width, picture.height);
        box.width = Math.round(picture.width * scale);
        box.height = Math.round(picture.height * scale);
        box.getContext("2d")?.drawImage(picture, 0, 0, box.width, box.height);
      }
      picture.close();
    });
    return () => {
      isGone = true;
    };
  }, [file]);
  return <canvas ref={canvas} role="img" aria-label={name} />;
}
