---
title: Back up or move scans
description: Copy all scans and photos of a site to your computer, and put them back or move them to another storage product.
---

A backup of the database does not hold the scans and photos. This command copies them all to a folder on your computer, whichever storage your site uses. In Docker with the usual settings you do not need it, because [that backup](/smorgasbook/host/docker/#back-up) holds everything.

## Once: prepare your computer

1. Install [Node.js](https://nodejs.org) 24 and [Git](https://git-scm.com).
2. Download Smorgasbook, or your own copy of it. Use the version your site runs:

   ```bash
   git clone --branch release https://github.com/thedude459/smorgasbook.git
   cd smorgasbook
   npm ci --ignore-scripts
   ```

3. In that folder, make a file named `.env.scans` with your site's [settings for scans](/smorgasbook/host/settings/#where-scans-are-kept). For Vercel Blob:

   ```bash
   SCAN_STORE=vercel-blob
   BLOB_READ_WRITE_TOKEN=…
   ```

   For S3, use `SCAN_STORE=s3` and the same `S3_` settings as the site.

This file opens everyone's scans. Git leaves it out, but never send it to anyone, and delete it when you are done.

### The token for Vercel Blob

A site on Vercel needs no token, but your computer does. In Vercel, open the store the site uses. If its settings offer **Restore Token**, press it. Vercel then adds `BLOB_READ_WRITE_TOKEN` to the project's environment variables, from where you can copy it. If the project has a prefix for this store, the name starts with it, but in `.env.scans` it is always `BLOB_READ_WRITE_TOKEN`.

The token works for anyone who has it, until you **revoke** it in the same settings. Do that after each backup. Your site keeps working if it uses `BLOB_STORE_ID` or `SCAN_BLOB_STORE_ID`.

## Copy everything to your computer

First [back up the database](/smorgasbook/host/vercel/#back-up). Then:

```bash
npm run copy-scans -- out ~/smorgasbook-scans
```

If it stops halfway, run it again: it copies only what is missing. The same goes for the next backup into this folder.

Scans that people delete on the site stay in your folder. Start with a new folder now and then, and delete the old one, so that what they removed is really gone.

## Put it back

```bash
npm run copy-scans -- in ~/smorgasbook-scans
```

It adds what is missing on the site, and never replaces or deletes a file. Restore the database too, if that was lost: the scans alone do not say which recipe they belong to.

## Move to another storage product

1. Copy everything **out**, as above.
2. Change `.env.scans` to the settings of the new storage, and copy everything **in**.
3. Give the site the new settings, and deploy or start it again.
4. Copy **out** of the old storage and **in** to the new one once more, for scans that were added meanwhile.
5. Open a few recipes with scans. Only then delete the old storage.

To move from Docker's folder, step 1 is the [backup](/smorgasbook/host/docker/#back-up). Unpack it, and use the folder `scans` in it.
