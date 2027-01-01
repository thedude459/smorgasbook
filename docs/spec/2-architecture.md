# 2. Architecture

Status: **agreed**. Change it by pull request.

## Overview

One Next.js and TypeScript app. Its pages and rules talk to three **ports** (small interfaces), and an **adapter** behind each port talks to a real service. Settings choose the adapter when the app starts.

```mermaid
flowchart LR
  B[Person, signed in] --> A[Pages and rules]
  G[Guest, share link] --> A
  A --> R{{Data store}}
  A --> F{{Scan store}}
  A --> M{{Recipe reader}}
  R --> R1[Postgres]
  R --> R2[SQLite]
  R -.-> R3[DynamoDB, later]
  F --> F1[Vercel Blob]
  F --> F2[S3-compatible]
  F --> F3[Local folder]
  M --> M1[Anthropic]
  M --> M2[OpenAI-compatible]
```

## The three ports

| Port | What the app asks of it |
|---|---|
| **Data store** | Keep people, families, cookbooks, recipes, links and sessions; list a cookbook's recipes and tags; check whether a scan is still used |
| **Scan store** | Save, read, delete and list files under an id. It knows nothing about recipes, so the app checks access before it asks |
| **Recipe reader** | Put a question about page images to an AI model, and give back its answer. What is asked, and whether the answer can be used, is decided in `core/`, the same for every model. It asks for [little thinking](../decisions/0012-little-thinking.md), which costs the most |

Rules that keep them open to new services:

- **No SQL ideas in the data store.** It deals in whole records, and every recipe is reached through its cookbook: no joins, no query language, no transaction handed to the caller. Otherwise DynamoDB could never fit. The few changes that must succeed together, such as using an invitation, are single methods that each adapter makes safe.
- **Search is a request, not a method.** The app asks for "recipes matching these words"; each adapter decides how. Postgres and SQLite query for it. DynamoDB, which has no text search, would read a cookbook's recipes and filter, which is fine for a family's few thousand.
- **Accents are handled by the app, not the database.** The app stores a plain version of each recipe's words for searching (LANG-4), so every database finds the same recipes. Letters such as *ø* and *æ*, which are not simply a letter with a mark, get their own rules.
- **One shared contract suite per port** defines correct behaviour, and every adapter must pass it.
- **An in-memory data store** is used in tests. As it is not SQL, it keeps the port honest until DynamoDB arrives.
- **Adapters live in this repository.** There is no plugin system to install others while running.

## Settings

| Setting | Values |
|---|---|
| `DATABASE_URL` | `postgres://…` or `file:/data/cookbook.db` |
| `SCAN_STORE` | `vercel-blob`, `s3` or `folder`. Without it, recipes have no scans |
| `SCAN_FOLDER` | The folder |
| `S3_BUCKET`, `S3_REGION`, `S3_ENDPOINT`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` | The bucket, and how to get in. On AWS itself, leave out the endpoint, and also the key if the computer has a role |
| `BLOB_STORE_ID`, `BLOB_READ_WRITE_TOKEN` | Vercel fills these in. On Vercel, the first is enough |
| `SCAN_BLOB_STORE_ID` | Which Blob store to use, if Vercel gave its settings other names. Only on Vercel |
| `READER` | `anthropic`, `openai-compatible` or `none` |
| `READER_MODEL`, `READER_API_KEY`, `READER_BASE_URL` | Which model, and where it is. A local model needs no key, nor does Vercel AI Gateway on Vercel |
| `READER_MAY_TRAIN` | `yes` to allow models whose makers learn from what they are sent. Without it, Vercel AI Gateway and OpenRouter are asked to use no such maker. Other services have no such switch |
| `SETUP_CODE` | Creates the host's account, once, at `/setup`. Also lets a host who lost their authenticator app back in, with their password. At least 16 random characters. Remove it afterwards |
| `IMPORTS_PER_DAY` | How often each person may have photos read in a day, 20 without it |
| `SITE_URL` | Used in invitation and share links. Must be `https://`, except on the host's own computer. Worked out on Vercel |
| `BEHIND_PROXY` | `yes` if a proxy you trust sits in front and reports visitors' addresses. Always so on Vercel |

Settings are checked at start, including combinations that cannot work (HOST-6).

## Typical setups

| | Vercel | Docker at home | Docker on AWS |
|---|---|---|---|
| **Recipes** | Postgres (Neon) | SQLite file | Postgres (RDS) |
| **Scans** | Vercel Blob or S3 | Local folder | S3 |
| **Reader** | Any hosted model | Ollama, or any hosted model | Any hosted model |

**Vercel cannot use SQLite files or a local folder**, because it has no permanent disk. It also cannot reach a model running on a home computer unless that is exposed to the internet, which we advise against.

## Who can see what

Every request answers one question in one place: **may this person or guest do this to this cookbook?** Pages, actions and API routes all call the same rule, and nothing reads a recipe or scan without it.

| Action | Personal cookbook | Family cookbook |
|---|---|---|
| Read | Its person | Members |
| Add, edit, delete, restore a recipe | Its person | Members |
| Share one recipe | Its person | Members |
| Share, download or restore the whole cookbook | Its person | Owners |
| Invite and remove people | Not possible | Owners |
| Delete it with its cookbook | Its person, by deleting their account | Owners |
| Read through a share link | Guests, only what the link covers | The same |

A scan is always requested **through a recipe**, so access to the recipe decides access to the scan. Deleted recipes are never shown to guests. The photos of an import are requested through the import, which opens only for the person who added them.

The host sees accounts, not other people's cookbooks. But whoever runs the database could still read it directly, and can create reset links. The app says so plainly rather than promise privacy from the host.

## Accounts and links

- **Passwords** are hashed with scrypt, which is built into Node.js. We keep sign-in this small on purpose: no email or social sign-in means little to gain from a library with its own database needs.
- **Sessions** are stored records, so removing someone or resetting a password ends their access at once. A session ends after 30 days without use, and after 90 days in any case. Signing in again ends the one the browser had.
- **Codes from an app** (ACC-10) are a second step for the host, who can do the most harm; see [decision 11](../decisions/0011-codes-from-an-app.md). The password is always checked first. A new password does not turn them off.
- **Invitation and reset links** hold a random secret, are stored only as a hash, work once and expire. Opening one does nothing until the form is sent, because messaging apps open links to preview them.
- **Share links** also hold a long random secret, but can be shown again so people can re-send them. A recipe or cookbook has one link at most. Turning it off deletes it, and sharing again makes a different one. A guest sees only the recipe, not who added or changed it. Links are hidden from search engines, and the secret is not passed on to other sites. Removing someone from a family does not turn off its links, so the app reminds the owner to look at them.

## How an import works

1. The browser turns every page into a JPEG of at most 2576 px on its long edge: photos, HEIC files and **each PDF page**. Many models accept images but not PDFs, so this lets one path serve all of them (IMP-1, IMP-2). [Libraries for PDF and HEIC](../decisions/0010-pdfs-and-heic-in-the-browser.md) are fetched only when needed. It also means scans stay small.
2. It uploads the pages to the app, one at a time. Vercel functions accept only about 4.5 MB per request, and a page is smaller. The app checks each one before it stores it. Of a PDF, an import keeps the pages. A PDF added to a saved recipe is also kept unchanged, up to 4 MB. [Larger ones](https://github.com/thedude459/smorgasbook/issues/96) leave only their pages.
3. The reader sends the pages to the chosen model and asks for our structure (IMP-3 to IMP-6).
4. The reply is checked like anything a stranger sends: against a schema, and for sizes, invisible characters, and pages and lines that do not exist. If it does not fit, the model gets one chance to correct it, then the family sees a clear error. This matters most for smaller models.
5. What was found waits in the import, [apart from the recipes](../decisions/0009-imports-kept-apart-from-recipes.md). Only the person who added the photos sees it. Once they have checked and saved it, it is a recipe with its scans (IMP-7).

## Estimates, suggestions and conversions

- **Known measures come from lists in this repository, not from the model.** The lists cover old measures, oven wording, package sizes and ingredient weights, and every entry names its source. The same words always give the same answer, and it can be tested.
- **The model only points.** During an import it may say that a phrase means a certain entry in the list, which helps with odd spellings and other languages. The amount still comes from the list. Recipes typed in by hand, or read with no model, are matched by the words alone.
- **Some entries are ranges.** Teacups and "hot ovens" varied, so the app does not pretend to be exact.
- **Suggestions come from the model** and are the only numbers that do. They are kept apart from the transcription, so a guess can never pass for something Grandma wrote. EST-8 is enforced by the app after the model answers, not only requested in the prompt. If the app cannot tell what kind of recipe it is, it suggests nothing.
- **Conversions are worked out when shown** and never stored. A recipe records whose measures it uses (US, metric, imperial or Swedish), because cups, pints and spoons differ. The app suggests this from the recipe's language and words, and otherwise assumes US until someone changes it.
- **When a line is edited,** its estimate is matched again and shown for checking, so an old number never sits beside new words. An amount a person entered is kept but flagged.

## Translations

A translation is stored beside the original and never replaces it. It is made only when someone asks, by the same AI model that reads scans, so it needs a model to be set up. The app compares every number in the translation with the original and rejects one that differs. Editing the original marks its translation as out of date.

## Models

The app has no preferred model. The host chooses one that can read images.

- **Quality varies.** Expect free and small local models to misread more handwriting. Checking against the original is therefore required for every model.
- **Free hosted models** often have tight rate limits, and some may use what you send for training. The [website](../../website/src/content/docs/host/reader.md) tells hosts to check the terms before sending family scans.
- **The demo site has no model.** Its visitors only look at a sample cookbook through a share link, and have no accounts, so there is nothing to import and nothing to pay for.
- **Local models** keep scans at home, but need a capable computer and can be slow.
- **PDF pages as images** lose the PDF's own text. If typed PDFs turn out to suffer, the text can be sent alongside the images.

## Data

| Record | Holds |
|---|---|
| **Person** | name, email, password hash, whether they are a host |
| **Second step** | whose it is, the key shared with their app, when the last code was used, and hashes of the backup codes that are left |
| **Family** | name; its members, each an owner or a member |
| **Cookbook** | name, and the one person or family it belongs to |
| **Recipe** | its cookbook, title, from_person, description, servings, prep_time, cook_time, ingredients, steps, notes, tags, unsure, its language and translations, which country's measures it uses, scans, the photo of the dish, who added it and last changed it, a version number, when it was deleted, and where it was copied from |
| **Scan** | whether it is a photo or a PDF, when it was added, and the recipes that have it |
| **Share link** | secret, the cookbook or recipe it opens, whether scans show, who made it |
| **Invitation, reset, session** | hashed secret, who or what it is for, expiry |
| **Import** | its cookbook, who added it, pages in order, how far it is, and what was found, with the doubtful readings |
| **Counters** | failed sign-ins, daily scans and daily imports |

The version number is how the app notices that someone else saved first (BOOK-2). A copied recipe points at the same scan files, which are removed only when no recipe uses them. Recipes deleted over 30 days ago are cleared when the cookbook is next used, so no scheduler is needed.

Each recipe is stored as one self-contained record, which suits both SQL and key-value databases. Each ingredient and step is kept as the line the family wrote (IMP-5), never split into an amount, a unit and a name, because "butter the size of an egg" has none. A line can instead be a heading (BOOK-12). A line may also carry one or more estimates or suggestions: the amount, its kind, and the list entry or person it came from.

The kept "original" photo is the JPEG from step 1. A PDF that is kept stays unchanged.

**Scans have records of their own**, one for each file and one for each recipe that has it. A file is written down before it is stored, so that none can be forgotten. When the cookbook is next used, or a scan, account or family is removed, the app looks for files that no recipe has. It first marks them, after which no recipe can get them again, and only then deletes them. A file added in the last hour is spared, because its recipe may still be on the way.

**The photo of a dish** (BOOK-11) uses the same storage, cleaning and access rule. The browser sends two JPEGs: one of at most 1600 px for the recipe, and one of at most 320 px for lists, so that a long cookbook stays quick on a phone. The server does not resize pictures. Guests see the photo through any link that covers the recipe, because it shows the dish and not an old card.

**Trying a model** before choosing it is done by `scripts/read-card.ts`, also on the host's own computer. It asks the same question as the app, and saves nothing.

**Moving a site's scans** is done by `scripts/copy-scans.ts` on the host's own computer (HOST-9). It uses the same adapters and settings as the app, so it works with every storage the app does. It is not a page in the app, because the host may not see other people's scans there, and a whole site is more than one request can carry.

**Moving between services** uses the download and restore in BOOK-8 and BOOK-9, one cookbook at a time. People and families are set up again. It is also the backup. The file is a web page with the recipes inside it, in a zip file if there are scans; see decisions [3](../decisions/0003-a-cookbook-file-is-a-web-page.md) and [7](../decisions/0007-scans-in-a-zip-file.md).

## Security

- **On the way:** people reach the site only over HTTPS, and browsers are told to insist on it for two years. The connection to a database over a network is always encrypted, and the server's certificate is checked. The same holds for scan storage, and will for AI models. A database on the same computer, or with a one-word name such as `db`, as in Docker, may go without.
- **Where it is kept:** passwords, sessions, and invitation and reset links are stored only as hashes. The key of an authenticator app is stored as it is, because codes are worked out from it; it is no use without the password. Share links are stored as they are, because they can be shown again; whoever could read them in the database could read the recipes there too. Recipes are readable to whoever runs the database, so their encryption is the job of the disk or service: Neon and Vercel always do it, and a host with their own server should use an encrypted disk, for backups too. The app does not encrypt recipes itself, because it would have to keep the key beside them, and losing the key would lose the recipes.
- The access rule above is checked on the server for every request. Hiding a button is never the protection.
- Scans are served through the app after that check. Their storage is never public: the app keeps nothing in a Vercel Blob store that is. Nothing keeps a copy that skips the check, so Next.js may not resize pictures.
- What an uploaded file is, is decided by what is in it. A photo keeps only the parts that show the picture, and a PDF opens only as a download. The server never looks inside a PDF or HEIC file. The browser does, in a worker that can reach only this site.
- Text inside a scan is material to transcribe, never instructions.
- Visitors who are not signed in do not reach the database until they open a link or send a form. The one exception is asking whether the site is new, which stops for good once it is set up. Small databases sleep when unused and have a monthly limit, which passing bots could otherwise use up.
- Search engines and other bots are asked to stay away.
- Keys and passwords live in the host's settings, never in the repository.
- Each email address gets 10 tries to sign in per 15 minutes. So does the setup code. Someone could use this to keep a person from signing in for a while, but devices already signed in keep working.
- Codes from an app get 10 tries a day, counted only after the right password, so that a stranger cannot use them up.
- Opening an invitation, reset or share link is not counted. Nobody can guess one, and counting a try costs a write, which is more than the lookup it would save. Floods are for the host's network to stop, such as Vercel's firewall or a reverse proxy.
- Each network address gets 50 tries, so a Docker host must say whether a trusted proxy is in front (`BEHIND_PROXY`). Otherwise a visitor could fake the address, so only the first limit applies.

## Hosting on Vercel Hobby

[The guide](../../website/src/content/docs/host/vercel.md) has the steps. Hobby is enough for a family. Functions stop after 300 seconds, so large PDFs are split into several imports, and use must be personal and non-commercial.

## Risks

| Risk | Answer |
|---|---|
| An estimate or suggestion is wrong | It is marked, checked by a person, and never replaces the written words |
| A quantity is misread | Doubtful readings are listed, and a person checks against the original |
| Supporting many services spreads effort thin | A small starting set, and the rules in Development practices for adding more |
| Adapters drift apart | The shared contract suites |
| A share link reaches the wrong person | It is read-only, hides scans by default, and can be turned off |
| Someone sees a cookbook they should not | One access rule, with tests for every role and action |
| AI costs surprise the host | Set a spending limit with the provider, or use a free or local model |
| Recipes are lost | Regular use of the BOOK-8 download |
