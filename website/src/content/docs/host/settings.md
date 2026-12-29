---
title: Settings
description: Every setting of Smorgasbook, and what it means.
---

Settings are environment variables. On Vercel, they are in the project's settings, and a change needs a new deployment. In Docker, they are in `.env` and `compose.yaml`.

| Setting | Value |
|---|---|
| `DATABASE_URL` | Where the recipes are kept: `postgres://…`, or `file:/data/cookbook.db` for a file. Vercel needs Postgres. The Docker image uses a file unless you say otherwise |
| `SITE_URL` | The site's address, used in invitation links. It must start with `https://`, except on localhost. Vercel fills it in by itself |
| `SETUP_CODE` | Creates the host's account at `/setup`, once. At least 16 random characters. Remove it afterwards |
| `BEHIND_PROXY` | `yes` if a proxy that you trust reports visitors' addresses. This is always so on Vercel |

## Where scans are kept

Scans are photos and PDFs of the original recipe. Without `SCAN_STORE`, recipes simply have none.

| Setting | Value |
|---|---|
| `SCAN_STORE` | `folder`, `vercel-blob` or `s3`. The Docker image uses a folder unless you say otherwise. Vercel cannot use a folder |
| `SCAN_FOLDER` | For `folder`: which one. In Docker, `/data/scans`, beside the recipes |
| `BLOB_STORE_ID`, `BLOB_READ_WRITE_TOKEN` | For `vercel-blob`: Vercel fills these in when you [connect a store](/smorgasbook/host/vercel/#keep-scans) |
| `S3_BUCKET` | For `s3`: the name of the bucket |
| `S3_REGION` | The bucket's region, such as `eu-west-1`. Not needed with most services other than AWS |
| `S3_ENDPOINT` | The address of the service, such as Cloudflare R2 or MinIO. Leave it out for AWS |
| `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` | The key. On AWS, leave both out if the computer has a role that may use the bucket |

Keep the bucket private: scans can show names and addresses, and the app hands them out itself, only to people who may see the recipe. Give the key access to this one bucket only: to read, write, delete and list its objects.

**Changing the place later does not move scans that are already there.** Copy the files first, under the same names.

If a setting is missing or wrong, the log names it. A wrong key or bucket shows only when someone uses a scan.

`DATABASE_URL`, `SETUP_CODE`, `BLOB_READ_WRITE_TOKEN` and `S3_SECRET_ACCESS_KEY` are secrets. Never put them in a public place, such as an issue on GitHub.
