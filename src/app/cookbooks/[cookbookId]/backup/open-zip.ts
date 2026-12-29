import {
  BlobReader,
  BlobWriter,
  ZipReader,
  type FileEntry,
} from "@zip.js/zip.js/lib/zip-core-native.js";

/** A downloaded cookbook with scans. */
export interface OpenZip {
  /** The page with the recipes. */
  page: Blob;
  /**
   * @param path - seen from the page
   * @returns `null` if it is not there, damaged, or too large to be a scan
   */
  readScan: (path: string) => Promise<Blob | null>;
}

/**
 * Opens a downloaded cookbook, also one that was unpacked and packed again.
 *
 * @returns `null` if there is no cookbook in it, or its page is too large
 */
export async function openZip(
  file: File,
  maxPageBytes: number,
  maxScanBytes: number,
): Promise<OpenZip | null> {
  const zip = new ZipReader(new BlobReader(file), {
    // Notices damaged files, which it does not do by itself.
    checkCrc32: true,
    // The site's security policy allows no workers.
    useWebWorkers: false,
  });
  const files = new Map<string, FileEntry>();
  try {
    for (const entry of await zip.getEntries()) {
      // A Mac adds hidden files of its own.
      const isHidden = /(^|\/)(__MACOSX\/|\.)/.test(entry.filename);
      if (!entry.directory && !isHidden) files.set(entry.filename, entry);
    }
  } catch {
    // Not a zip, or a broken one.
    return null;
  }
  const read = async (path: string, maxBytes: number) => {
    const entry = files.get(path);
    if (!entry || entry.uncompressedSize > maxBytes) return null;
    // A damaged one is as good as none.
    return entry.getData(new BlobWriter()).catch(() => null);
  };
  const pagePath = [...files.keys()].find((path) => /\.html$/i.test(path));
  const page = pagePath && (await read(pagePath, maxPageBytes));
  if (!page) return null;
  const folder = pagePath.slice(0, pagePath.lastIndexOf("/") + 1);
  return { page, readScan: (path) => read(folder + path, maxScanBytes) };
}
