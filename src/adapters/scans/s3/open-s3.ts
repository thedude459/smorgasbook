import {
  DeleteObjectCommand,
  GetObjectCommand,
  NoSuchKey,
  paginateListObjectsV2,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import type { ScanStore } from "../../../core/ports/scan-store";
import { guardScans } from "../guard-scans.ts";

/** Where the files are kept, and how to get in. */
interface S3Options {
  bucket: string;
  region: string;
  /** The service's address, or `null` for AWS itself. */
  endpoint: string | null;
  /** `null` to use the role that AWS gives to the computer. */
  keys: { accessKeyId: string; secretAccessKey: string } | null;
}

/** Keeps scans in a bucket on AWS S3, Cloudflare R2, MinIO or the like. */
export function openS3(options: S3Options): ScanStore {
  const { bucket: Bucket, region, endpoint, keys } = options;
  const client = new S3Client({
    region,
    ...(keys && { credentials: keys }),
    // Few other services know a name for each bucket, such as bucket.host.
    ...(endpoint && { endpoint, forcePathStyle: true }),
    // Nor do they all know the newer checksums. HTTPS already protects these.
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
    requestHandler: {
      connectionTimeout: 5_000,
      requestTimeout: 20_000,
      throwOnRequestTimeout: true,
    },
  });
  const Prefix = "scans/";
  const nameOf = (id: string) => `${Prefix}${id}`;

  return guardScans({
    async save(id, Body) {
      await client.send(
        new PutObjectCommand({ Bucket, Key: nameOf(id), Body }),
      );
    },

    async read(id) {
      try {
        const { Body } = await client.send(
          new GetObjectCommand({ Bucket, Key: nameOf(id) }),
        );
        return (await Body?.transformToByteArray()) ?? null;
      } catch (error) {
        if (error instanceof NoSuchKey) return null;
        throw error;
      }
    },

    async delete(ids) {
      await Promise.all(
        ids.map((id) =>
          client.send(new DeleteObjectCommand({ Bucket, Key: nameOf(id) })),
        ),
      );
    },

    async list() {
      const ids: string[] = [];
      for await (const { Contents = [] } of paginateListObjectsV2(
        { client },
        { Bucket, Prefix },
      )) {
        ids.push(...Contents.map(({ Key = "" }) => Key.slice(Prefix.length)));
      }
      return ids;
    },
  });
}
