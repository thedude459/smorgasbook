import { randomUUID } from "node:crypto";
import { mkdtemp, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { openScanStore } from "./open-scan-store";

let folder: string;

beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), "smorgasbook-"));
});

afterEach(() => rm(folder, { recursive: true }));

describe("a folder for scans (HOST-3, HOST-6)", () => {
  it("is created, for the app alone, and keeps its files", async () => {
    const path = join(folder, "scans");
    const id = randomUUID();
    const file = new Uint8Array([1, 2, 3]);
    await (await openScanStore({ kind: "folder", path })).save(id, file);
    expect((await stat(path)).mode & 0o777).toBe(0o700);
    const reopened = await openScanStore({ kind: "folder", path });
    expect(await reopened.read(id)).toEqual(file);
  });

  it("is not created on a disk that is not attached", async () => {
    const path = join(folder, "missing", "scans");
    await expect(openScanStore({ kind: "folder", path })).rejects.toThrow(
      /^SCAN_FOLDER: the folder .*missing does not exist/,
    );
  });

  it("must be a folder", async () => {
    const path = join(folder, "file");
    await writeFile(path, "");
    await expect(openScanStore({ kind: "folder", path })).rejects.toThrow(
      /^SCAN_FOLDER: the app may not write to/,
    );
  });
});

it("opens the other places without asking them anything yet", async () => {
  const keys = { accessKeyId: "name", secretAccessKey: "made up" };
  for (const scans of [
    { kind: "vercel-blob", access: { storeId: "store_1" } },
    { kind: "s3", bucket: "b", region: "auto", endpoint: null, keys },
  ] as const) {
    expect(await openScanStore(scans)).toHaveProperty("read");
  }
});
