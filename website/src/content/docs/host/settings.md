---
title: Settings
description: Every setting of Smorgasbook, and what it means.
---

Settings are environment variables. On Vercel, they are in the project's settings, and a change needs a new deployment. In Docker, they are in `.env` and `compose.yaml`.

| Setting | Value |
|---|---|
| `DATABASE_URL` | Where the recipes are kept: `postgres://…`, or `file:/data/cookbook.db` for a file. Vercel needs Postgres. The Docker image uses a file unless you say otherwise |
| `SITE_URL` | The site's address, used in invitation links. It must start with `https://`, except on localhost. Vercel fills it in by itself |
| `SETUP_CODE` | Creates the host's account at `/setup`, once. Also gets you back in [without your authenticator app](/smorgasbook/host/people/#lost-the-app). At least 16 random characters. Remove it afterwards |
| `BEHIND_PROXY` | `yes` if a proxy that you trust reports visitors' addresses. This is always so on Vercel |

## Where scans are kept

Scans are photos and PDFs of the original recipe. Without `SCAN_STORE`, recipes simply have none.

| Setting | Value |
|---|---|
| `SCAN_STORE` | `folder`, `vercel-blob` or `s3`. The Docker image uses a folder unless you say otherwise. Vercel cannot use a folder |
| `SCAN_FOLDER` | For `folder`: which one. In Docker, `/data/scans`, beside the recipes |
| `BLOB_STORE_ID`, `BLOB_READ_WRITE_TOKEN` | For `vercel-blob`: Vercel fills these in when you [connect a store](/smorgasbook/host/vercel/#keep-scans) |
| `SCAN_BLOB_STORE_ID` | For `vercel-blob` on Vercel: the id of the store to use. Only needed when Vercel [asked for a prefix](/smorgasbook/host/vercel/#a-store-for-previews-too) |
| `S3_BUCKET` | For `s3`: the name of the bucket |
| `S3_REGION` | The bucket's region, such as `eu-west-1`. Not needed with most services other than AWS |
| `S3_ENDPOINT` | The address of the service, such as Cloudflare R2 or MinIO. Leave it out for AWS |
| `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` | The key. On AWS, leave both out if the computer has a role that may use the bucket |

Keep the bucket private: scans can show names and addresses, and the app hands them out itself, only to people who may see the recipe. Give the key access to this one bucket only: to read, write, delete and list its objects.

### Which products work

You are not tied to one company. Most storage products speak the language of Amazon's S3, and `s3` works with those:

- **On your own computer or network:** `folder`, also on a network drive that is attached to the computer. Or a server of your own that speaks S3, such as MinIO, Garage or Versity
- **Online:** AWS S3, Cloudflare R2, Backblaze B2, Wasabi, DigitalOcean Spaces, Hetzner, Scaleway, or Google Cloud Storage with an HMAC key
- **On Vercel:** `vercel-blob` is the easiest, but any of the online ones works too
- **Anything else,** such as Azure: a program such as [rclone](https://rclone.org/commands/rclone_serve_s3/) can stand in between and speak S3 for it. Its makers still call that part experimental

We test every change with a folder and with Versity, and have tried rclone. The others should work, because they speak the same language. If one does not, [tell us](https://github.com/thedude459/smorgasbook/issues).

### Change to another one later

The files are ordinary copies of your scans, so you can take them along. Changing the setting does not move them: [copy them](/smorgasbook/host/scans/#move-to-another-storage-product). In a folder, they are directly in it. In S3 and Vercel Blob, they are under `scans/`. Keep each file's name.

## Which AI model reads scans

It needs a [place for scans](/smorgasbook/host/scans/) too. Without `READER`, nobody's scans are sent anywhere, and recipes are written by hand. [Read old cards with AI](/smorgasbook/host/reader/) helps you choose.

| Setting | Value |
|---|---|
| `READER` | `openai-compatible`, `anthropic` or `none` |
| `READER_MODEL` | The service's own name for the model. It must be able to read pictures |
| `READER_API_KEY` | The key. Leave it out for a model on your own computer, and for Vercel AI Gateway if the site is on Vercel |
| `READER_BASE_URL` | For `openai-compatible`: the address of the service |
| `READER_MAY_TRAIN` | `yes` to allow models whose makers learn from what they are sent. Some free models work only with this |
| `IMPORTS_PER_DAY` | How often each person may have photos read in a day. 20 if you leave it out |

If a setting is missing or wrong, the log names it. A wrong key, bucket or model shows only when someone uses it.

`DATABASE_URL`, `SETUP_CODE`, `BLOB_READ_WRITE_TOKEN`, `S3_SECRET_ACCESS_KEY` and `READER_API_KEY` are secrets. Never put them in a public place, such as an issue on GitHub.
