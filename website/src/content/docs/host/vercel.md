---
title: Run it on Vercel
description: Run Smorgasbook on the free plans of Vercel and Neon.
---

This runs Smorgasbook on Vercel, with the recipes in a Postgres database at [Neon](https://neon.com). Both have a free plan that is enough for a family. Vercel's free plan, Hobby, is for personal, non-commercial use.

## What you need

Free accounts at GitHub, Vercel and Neon. Turn on two-factor sign-in for all three: whoever gets into them gets into the cookbooks.

## Start it

1. **Fork** [the repository](https://github.com/thedude459/smorgasbook/fork), and clear "Copy the `main` branch only". You need the `release` branch.
2. **Make the database** at Neon: a new project with the newest version of Postgres. Choose a region, and note it. Under "Connect", copy the connection string. It starts with `postgresql://` and holds the password, so treat it as one.
3. **Import your fork** at [vercel.com/new](https://vercel.com/new). Before you press Deploy, add two environment variables, for **Production** only and marked as sensitive:

   | Name | Value |
   |---|---|
   | `DATABASE_URL` | The connection string from Neon |
   | `SETUP_CODE` | At least 16 random characters. Make them with `openssl rand -hex 16` |

4. **Follow releases, not daily work.** In the project's settings, under Environments → Production, change the branch from `main` to `release`. Under Functions, choose the region nearest the database.
5. **Deploy the `release` branch:** Deployments → Create Deployment → `release`.
6. **Create your account:** go to `/setup` on the site's address and enter the setup code. Then delete `SETUP_CODE` in Vercel. It creates an account only once, but could help someone who knows your password to sign in as you.

If a setting is wrong, the page and the log name the one to fix.

### Keep scans

To keep photos and PDFs of the original recipes, the project needs a place for files:

1. In the project, open Storage, create a **Blob** store and choose **private** access. This cannot be changed later, and the app keeps nothing in a public one. Choose the region of the database.
2. Connect it to the project, for **Production** only.
3. Add the environment variable `SCAN_STORE` with the value `vercel-blob`, also for Production, and deploy again.

An S3 bucket works too: see [every setting](/smorgasbook/host/settings/#where-scans-are-kept).

#### A store for previews too

If you try changes on preview deployments, give them a store of their own, connected for **Preview** only. Never share one: a preview with a copy of your database could delete the files of the real site when it cleans up.

For the second store, Vercel may ask for a prefix, because the first already uses the usual names. Choose any, such as `PROD`. Then copy the store's id, which starts with `store_`, into the environment variable `SCAN_BLOB_STORE_ID`. Set it only for the environment this store is for.

### Your own domain

Add it in the project's settings, under Domains. Then set `SITE_URL` to it, such as `https://recipes.example.com`, for Production, and deploy again. Invitation links use that address.

## Previews

Vercel also builds a preview of other branches. Never give previews the `DATABASE_URL` of your real site, because unfinished work could then change your family's recipes. Without one, a preview only shows that the setting is missing. That is fine if you do not need previews.

### Try a version before you use it

Give previews a database of their own:

1. At Neon, make a second, **empty** project. Do not make a branch of the real one, because a branch copies your family's recipes.
2. In Vercel, add two environment variables for **Preview** only: `DATABASE_URL` with the connection string of the new project, and `SETUP_CODE` with a new code of at least 16 random characters. If Vercel asks for a branch, choose the one you want to try.
3. Under Deployments, open the menu of a preview and choose **Redeploy**. Settings only count for what is deployed after them.
4. Go to `/setup` on the preview's address and create an account. Then delete `SETUP_CODE` in Vercel. Use made-up recipes, such as the [sample cookbook](/smorgasbook/how-to/download/).

You set it up once. The same account works on every preview that uses this database, but you sign in again on each new address.

If something is not right:

- **Your password does not work.** Go to `/setup`. If it offers to create an account, this database has none yet. The account of your real site is not in it.
- **Every preview asks to be set up again.** Each one is probably getting a database of its own. Look for a branch for each preview in the Neon project. If there are any, turn that off in the connection between Neon and Vercel.
- **A preview shows an error after you tried another version.** The other version may have changed the database. Start again with an empty one.

Vercel normally asks visitors of a preview to sign in to Vercel. Share links and QR codes therefore do not open there for guests.

## Back up

Regularly, and **before every update**. On a computer with the Postgres tools, version 17 or whichever Neon runs:

```bash
pg_dump "postgresql://…" > smorgasbook.sql
```

The file holds everyone's recipes and accounts, so keep it somewhere safe. It does not hold the scans and photos: right after it, [copy those too](/smorgasbook/host/scans/). Anyone can also [download their own cookbook](/smorgasbook/how-to/download/) in the app.

## Update

Back up first. Then open the `release` branch of your fork on GitHub and press **Sync fork**. Vercel deploys it by itself, and the database is brought up to date by the first visit.

Read the notes of the [release](https://github.com/thedude459/smorgasbook/releases) first: during beta, a minor release may need something from you. To go back to an older version, restore the backup too, because an older version cannot always read a newer database.

## How it is protected

- Vercel provides HTTPS and stops large attacks. In the project's firewall settings you can also turn on Bot Protection.
- The connection to the database is always encrypted, and the server's identity is checked.
- Visitors who are not signed in do not reach the database by opening a page, so passing bots do not use up the free plan.

See also [every setting](/smorgasbook/host/settings/) and [how to invite people](/smorgasbook/host/people/).
