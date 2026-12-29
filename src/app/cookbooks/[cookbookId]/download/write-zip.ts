import {
  TextReader,
  Uint8ArrayReader,
  ZipWriter,
} from "@zip.js/zip.js/lib/zip-core-native.js";

/** A file for the zip. `null` stands for one that is gone by now. */
export interface FileToZip {
  path: string;
  read: () => Promise<Uint8Array | string | null>;
}

/**
 * Writes files into a zip while it is being sent, one at a time, so that a
 * large cookbook needs little memory. If one cannot be read, the download
 * breaks off, because half a cookbook must not pass for a whole one.
 */
export function writeZip(files: FileToZip[]): ReadableStream<Uint8Array> {
  const { readable, writable } = new TransformStream<Uint8Array, Uint8Array>();
  void fill(writable, files);
  return readable;
}

async function fill(
  writable: WritableStream<Uint8Array>,
  files: FileToZip[],
): Promise<void> {
  // Photos and PDFs are as small as they get.
  const zip = new ZipWriter(writable, { level: 0, useWebWorkers: false });
  try {
    for (const { path, read } of files) {
      const file = await read();
      if (file === null) continue;
      const reader =
        typeof file === "string"
          ? new TextReader(file)
          : new Uint8ArrayReader(file);
      await zip.add(path, reader);
    }
    await zip.close();
  } catch (error) {
    // Also when the person stops the download, which is no problem.
    const details = error instanceof Error ? error.stack : typeof error;
    console.error("download: broke off", details);
    await writable.abort(error).catch(() => {
      // It was closed from the other side.
    });
  }
}
