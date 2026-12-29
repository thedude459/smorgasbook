import { randomBytes } from "node:crypto";
import { CreateBucketCommand, S3Client } from "@aws-sdk/client-s3";

/**
 * An S3-compatible server for tests, with a key that may create buckets. For
 * example `http://name:secret@localhost:7070`.
 */
export const testS3Url = process.env.TEST_S3_URL;

if (!testS3Url && process.env.CI) {
  throw new Error("TEST_S3_URL must be set in CI.");
}

/** Creates an empty bucket, and says how to open it. */
export async function createTestBucket() {
  const url = new URL(testS3Url!);
  const options = {
    bucket: `test-${randomBytes(8).toString("hex")}`,
    region: "us-east-1",
    endpoint: url.origin,
    keys: { accessKeyId: url.username, secretAccessKey: url.password },
  };
  const client = new S3Client({
    region: options.region,
    endpoint: options.endpoint,
    credentials: options.keys,
    forcePathStyle: true,
  });
  await client.send(new CreateBucketCommand({ Bucket: options.bucket }));
  client.destroy();
  return options;
}
