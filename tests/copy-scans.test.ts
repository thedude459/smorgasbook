import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { openS3 } from "../src/adapters/scans/s3/open-s3";
import { createTestBucket, testS3Url } from "./contract/test-s3";

let folder: string;

beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), "smorgasbook-"));
});

afterEach(() => rm(folder, { recursive: true }));

/** Runs the command as a host does, with only these settings. */
function run(args: string[], settings: Record<string, string>) {
  return new Promise<{ failed: boolean; output: string }>((done) => {
    execFile(
      process.execPath,
      ["scripts/copy-scans.ts", ...args],
      { env: { NODE_ENV: "test", ...settings } },
      (error, stdout, stderr) =>
        done({ failed: error !== null, output: stdout + stderr }),
    );
  });
}

describe("npm run copy-scans (HOST-9)", () => {
  it.skipIf(!testS3Url)(
    "copies a bucket to a folder that is not there yet, and to another place",
    async () => {
      const { bucket, region, endpoint, keys } = await createTestBucket();
      const id = randomUUID();
      const file = Buffer.from("made up");
      await openS3({ bucket, region, endpoint, keys }).save(id, file);

      const backup = join(folder, "new", "backup");
      const out = await run(["out", backup], {
        SCAN_STORE: "s3",
        S3_BUCKET: bucket,
        S3_REGION: region,
        S3_ENDPOINT: endpoint,
        S3_ACCESS_KEY_ID: keys.accessKeyId,
        S3_SECRET_ACCESS_KEY: keys.secretAccessKey,
      });
      expect(out).toMatchObject({ failed: false });
      expect(out.output).toContain("Copied 1. 0 were there already.");
      expect(out.output).not.toContain(keys.secretAccessKey);
      expect(await readFile(join(backup, id))).toEqual(file);
      expect((await stat(backup)).mode & 0o777).toBe(0o700);

      const other = join(folder, "other");
      const settings = { SCAN_STORE: "folder", SCAN_FOLDER: other };
      expect(await run(["in", backup], settings)).toMatchObject({
        failed: false,
      });
      expect(await readFile(join(other, id))).toEqual(file);
    },
  );

  it.each([
    ["no settings", ["out", "backup"], {}, /^SCAN_STORE: is missing/],
    ["no folder", ["out"], {}, /npm run copy-scans -- out <folder>/],
    ["an unknown word", ["back", "x"], {}, /npm run copy-scans/],
    ["a folder name with a space in it", ["out", "my", "x"], {}, /npm run/],
  ])("explains %s", async (_, args, settings, message) => {
    const { failed, output } = await run(args, settings);
    expect(failed).toBe(true);
    expect(output).toMatch(message);
  });

  it("says so if there is nothing to put back", async () => {
    await writeFile(join(folder, "notes.txt"), "not a scan");
    const settings = {
      SCAN_STORE: "folder",
      SCAN_FOLDER: join(folder, "site"),
    };
    const empty = await run(["in", folder], settings);
    expect(empty).toMatchObject({ failed: true });
    expect(empty.output).toContain("There are no scans in");
    const missing = await run(["in", join(folder, "missing")], settings);
    expect(missing).toMatchObject({ failed: true });
    expect(missing.output).toContain("no such file or directory");
  });
});
