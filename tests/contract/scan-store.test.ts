import { randomUUID } from "node:crypto";
import { mkdtemp, readdir, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { openFolder } from "../../src/adapters/scans/folder/open-folder";
import { openS3 } from "../../src/adapters/scans/s3/open-s3";
import { openVercelBlob } from "../../src/adapters/scans/vercel-blob/open-vercel-blob";
import { describeScanStore } from "./scan-store.contract";
import { createTestBucket, testS3Url } from "./test-s3";
import { makeVercelBlobStandIn, standInToken } from "./vercel-blob-stand-in";

const file = new Uint8Array([1, 2, 3]);
const unavailable = { name: "AppError", kind: "service-unavailable" };

describe("a folder", () => {
  let folder: string;

  beforeAll(async () => {
    folder = await mkdtemp(join(tmpdir(), "smorgasbook-"));
  });

  afterAll(() => rm(folder, { recursive: true, force: true }));

  describeScanStore("Folder", async () => openFolder(folder));

  it("lets no other user of the computer read a scan", async () => {
    const id = randomUUID();
    await openFolder(folder).save(id, file);
    expect((await stat(join(folder, id))).mode & 0o777).toBe(0o600);
  });

  it("leaves no unfinished file behind", async () => {
    const id = randomUUID();
    const store = openFolder(join(folder, "missing"));
    await expect(store.save(id, file)).rejects.toMatchObject(unavailable);
    await openFolder(folder).save(id, file);
    const names = await readdir(folder);
    expect(names.filter((name) => name.endsWith(".unfinished"))).toEqual([]);
  });

  it("does not list what is not a scan", async () => {
    await writeFile(join(folder, "notes.txt"), "");
    await writeFile(join(folder, `${randomUUID()}.unfinished`), "");
    for (const id of await openFolder(folder).list()) {
      expect(id).toMatch(/^[0-9a-f-]{36}$/);
    }
  });

  it("does not take a broken disk for a missing scan", async () => {
    // A file where the folder should be
    const id = randomUUID();
    await openFolder(folder).save(id, file);
    await expect(
      openFolder(join(folder, id)).read(randomUUID()),
    ).rejects.toMatchObject(unavailable);
  });
});

describe.skipIf(!testS3Url)("with TEST_S3_URL", () => {
  let options: Awaited<ReturnType<typeof createTestBucket>>;

  beforeAll(async () => {
    options = await createTestBucket();
  });

  describeScanStore("S3", async () => openS3(options));

  it("keeps files that nobody can read without the key", async () => {
    const id = randomUUID();
    await openS3(options).save(id, file);
    const address = `${options.endpoint}/${options.bucket}/scans/${id}`;
    expect((await fetch(address)).status).toBe(403);
  });

  it("lists more files than the service names at a time", async () => {
    const many = await createTestBucket();
    const store = openS3(many);
    const ids = Array.from({ length: 1_010 }, () => randomUUID());
    while (ids.length > 0) {
      await Promise.all(ids.splice(-50).map((id) => store.save(id, file)));
    }
    expect(await store.list()).toHaveLength(1_010);
  }, 30_000);

  it("does not take a wrong key or bucket for a missing scan", async () => {
    const wrongKey = { ...options.keys, secretAccessKey: "wrong" };
    for (const wrong of [{ keys: wrongKey }, { bucket: "no-such-bucket" }]) {
      const store = openS3({ ...options, ...wrong });
      await expect(store.read(randomUUID())).rejects.toMatchObject(unavailable);
      await expect(store.save(randomUUID(), file)).rejects.toMatchObject(
        unavailable,
      );
      await expect(store.list()).rejects.toMatchObject(unavailable);
    }
  });
});

describe("a stand-in for Vercel Blob", () => {
  beforeAll(() => {
    vi.stubGlobal("fetch", makeVercelBlobStandIn());
  });

  afterAll(() => {
    vi.unstubAllGlobals();
  });

  describeScanStore("Vercel Blob", async () =>
    openVercelBlob({ token: standInToken }),
  );

  it("does not take a wrong token for a missing scan", async () => {
    const store = openVercelBlob({ token: "vercel_blob_rw_teststore_wrong" });
    await expect(store.read(randomUUID())).rejects.toMatchObject(unavailable);
    await expect(store.save(randomUUID(), file)).rejects.toMatchObject(
      unavailable,
    );
  });
});

describe("a Vercel Blob store that was made as public", () => {
  const refused = {
    ...unavailable,
    message: expect.stringMatching(/connect one with private access/) as string,
  };
  const store = openVercelBlob({ token: standInToken });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("keeps nothing there, even if Vercel would", async () => {
    const files = new Map<string, Uint8Array>();
    vi.stubGlobal("fetch", makeVercelBlobStandIn("public", files));
    await expect(store.save(randomUUID(), file)).rejects.toMatchObject(refused);
    expect(files.size).toBe(0);
  });

  it("says what is wrong when Vercel refuses", async () => {
    const message = "Cannot use private access on a public store.";
    vi.stubGlobal("fetch", async () =>
      Response.json(
        { error: { code: "bad_request", message } },
        { status: 400 },
      ),
    );
    await expect(store.save(randomUUID(), file)).rejects.toMatchObject(refused);
  });
});
