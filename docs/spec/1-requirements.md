# 1. Requirements

Status: **agreed**. Change it by pull request.

## Vision

> A home for a family's recipes. Everyone has their own private cookbook, families build shared ones together, and anyone can be given a recipe with just a link.

Family recipes live on cards, in scans and in PDFs. This app turns them into cookbooks people can search and cook from, without losing the originals.

It is a public, MIT-licensed project. A **host** runs a copy for the people they invite. There is no public sign-up.

## People

| Who | What they can do |
|---|---|
| **Host** | Runs the site, chooses its services, manages accounts. Also has an account like anyone else |
| **Person** | Has an account and a personal cookbook, can start a family, and can belong to several |
| **Family member** | Adds, edits and deletes recipes in that family's cookbook |
| **Family owner** | A member who also invites and removes people, and shares the whole cookbook |
| **Guest** | Has a share link and no account. Reads, searches and prints |

Many will be on phones, often in a kitchen, and some will not be comfortable with technology. Guests especially.

## What it must do

Each requirement has an ID that tests and pull requests refer to.

### Accounts and families

| ID | Requirement | Done when |
|---|---|---|
| ACC-1 | Join by invitation only | Without a valid invitation link, nobody can create an account |
| ACC-2 | Sign in with email and password | No email service is needed for this or anything else |
| ACC-3 | Guessing is slowed down | Repeated wrong passwords are blocked for a while |
| ACC-4 | Recover a forgotten password | The host creates a one-time reset link and passes it on |
| ACC-5 | The first account is the host's | It can be created only with a setup code from the site's settings |
| ACC-6 | Leave the site | A person can delete their account and personal cookbook; the host can remove an account. The host's own account stays, because nobody else could manage the site |
| ACC-7 | Change your password | It needs the current one, and signs out every other device |
| ACC-8 | Sign out other devices | One button ends every sign-in but this one, for a lost phone. A device also has to sign in again after 30 days without use, and always after 90 |
| ACC-9 | An unlocked phone is not enough to take over accounts | The host types their password again to make a reset link or remove someone |
| ACC-10 | A stolen password is not enough to become the host | The host can turn on codes from an authenticator app. Signing in then takes a code too, which works once. Ten backup codes, or the setup code, let them back in without the app |
| FAM-1 | Start a family | Any person can, and becomes its owner |
| FAM-2 | Invite to a family | An owner's link lets a new or existing person join; it works once and expires after 7 days |
| FAM-3 | Belong to several families | Each family's cookbook is separate |
| FAM-4 | Remove or leave | Access ends at once; recipes already in the family cookbook stay. Share links still work, and owners are told so |
| FAM-5 | Always have an owner | The last owner must hand over before leaving |
| FAM-6 | Delete a family | An owner can delete it with its cookbook, after a clear warning and an offer to download the cookbook first |
| FAM-7 | Families cannot fill up the site | One person can start a family while they own fewer than 20. The message says what to do. Being in other families does not count |

### Cookbooks and sharing

| ID | Requirement | Done when |
|---|---|---|
| SHR-1 | A personal cookbook is private | No other person or family owner can open it in the app |
| SHR-2 | Any member can edit any recipe in the family cookbook | The recipe shows who added it and who last changed it |
| SHR-3 | Put a personal recipe in a family cookbook | It is copied, with its scans and credit; later edits to either do not affect the other |
| SHR-4 | Save a family recipe to a personal cookbook | Copied in the same way |
| SHR-5 | Share one recipe by link | A guest opens it with no account. The person can do this for their own recipes, any member for the family's |
| SHR-6 | Share a whole cookbook by link | Only its person or a family owner can create the link |
| SHR-7 | Links are read-only and can be turned off | A guest cannot change anything; a link that is off stops working at once. The link to a deleted recipe can be turned off too |
| SHR-8 | Guests do not see scans unless allowed | Off by default, because old cards can carry names and addresses |
| SHR-9 | Easy for a guest | One tap opens a page with large text and a print button; a QR code can be printed |

### Importing

| ID | Requirement | Done when |
|---|---|---|
| IMP-1 | Import from photos, including iPhone HEIC | A JPEG, PNG or HEIC becomes a draft recipe |
| IMP-2 | Import from PDFs, typed or scanned | Both kinds become draft recipes |
| IMP-3 | One recipe can span several files | The front and back of a card become one recipe |
| IMP-4 | One upload can hold several recipes | A PDF with three recipes makes three drafts |
| IMP-5 | Transcribe, don't rewrite | Wording, quantities and units match the source; missing details stay missing in the transcription |
| IMP-6 | Point out doubtful readings | A smudged "1/2" or "1 1/2" is listed for checking. Someone may save before every one is checked, and the line then stays marked until a person checks it |
| IMP-7 | A person checks every import | An import stays apart from the recipes until someone saves it, with the original beside the form. Until then, only the person who added it sees it, even in a family |
| IMP-8 | Failures are clear and lose nothing | The message says what to do, and the chosen files are still selected |
| IMP-9 | Works with no AI model | Without one, a photo can still start a recipe, which a person types in beside it |
| IMP-10 | Choose where it goes | An import lands in the personal cookbook or a chosen family's |

### Old measures and missing details

The written words are always the recipe. Everything here is added beside them and never replaces them.

| ID | Requirement | Done when |
|---|---|---|
| EST-1 | Explain old measures | "Butter the size of an egg" also shows an amount, marked as an estimate, on screen and in print |
| EST-2 | Only known measures | A measure is explained only if it is in the app's own list; "to taste" and "flour until stiff" are left alone |
| EST-3 | Explain oven wording | "Slow oven" also shows a temperature range |
| EST-4 | Explain old package sizes | "A No. 2 can" also shows a size |
| EST-5 | A person checks them | During review, each one can be kept, changed or removed |
| EST-6 | Family knowledge wins | An amount a person enters replaces the estimate and shows who gave it |
| EST-7 | Suggest a missing time or temperature | Offered during review as a suggestion, and left out unless a person accepts it |
| EST-8 | No suggestions where a guess could make someone ill | None for canning, preserving or curing; for meat, poultry, eggs and fish, the app points to official safe temperatures instead of a time alone |
| EST-9 | Show US and metric amounts | A reader can switch between as written, US and metric |
| EST-10 | Convert honestly | Cups become grams only for ingredients with a known weight, and millilitres otherwise |
| EST-11 | Know measures from other countries | Swedish *deciliter*, *matsked*, *tesked* and *kryddmått*, imperial cups and pints, and French names such as *cuillère à soupe* are understood and converted |

There are three kinds of help, shown differently because they deserve different trust:

| Kind | Example | Where it comes from | Default |
|---|---|---|---|
| **Conversion** | 1 cup flour, 120 g | Arithmetic and a list of ingredient weights | Available to every reader |
| **Estimate** | Butter the size of an egg, about 1/4 cup | A list of old measures | Shown once checked |
| **Suggestion** | No time given, perhaps 35 to 45 minutes | The AI model's guess | Left out until accepted |

### Languages

Families cook in more than one language, so recipes do too.

| ID | Requirement | Done when |
|---|---|---|
| LANG-1 | Keep a recipe in its own language | It is stored and shown as written, and the app knows which language it is |
| LANG-2 | Offer a translation beside it | A person can ask for one; the original is always one tap away, for guests too |
| LANG-3 | Check translations | A translation is marked as made by a machine until a person approves it, and its amounts, times and temperatures must match the original |
| LANG-4 | Search without accents | "kottbullar" finds *köttbullar*, and "tourtiere" finds *tourtière* |

### Recipes

| ID | Requirement | Done when |
|---|---|---|
| BOOK-1 | Write a recipe by hand | A recipe can be saved without any file |
| BOOK-2 | Edit safely together | If someone else saved first, the app says so instead of overwriting |
| BOOK-3 | Record whose recipe it is, and its story | Both show on the recipe |
| BOOK-4 | Search | Finds by title, ingredient, person or tag, across the cookbooks a person can see |
| BOOK-5 | Browse by tag | Choosing a tag shows only its recipes |
| BOOK-6 | Keep the original | The scan is shown on the recipe page |
| BOOK-7 | Print | A recipe prints cleanly without buttons or menus |
| BOOK-8 | Take a cookbook out | One download holds its recipes (schema.org Recipe format) and scans, readable without this app. It is a web page, or a zip file with that page if there are scans. A cookbook that is too large for one download comes in parts, each complete in itself |
| BOOK-9 | Put it back | That download restores into a cookbook on any supported database and storage. Restoring twice adds nothing twice, so one that broke off can be done again |
| BOOK-10 | Undo a delete | A deleted recipe can be restored for 30 days |
| BOOK-11 | Add a photo of the dish | It shows on the recipe and in the cookbook, for guests with a link too. A recipe without one looks just as finished |
| BOOK-12 | Write ingredients and steps row by row | Each has a box of its own. Rows can be added, moved, removed with an undo, and put under headings such as "For the sauce". Enter starts the next row, and pasting a list makes a row of each line |
| BOOK-13 | Less to type | Typing "but" offers *butter*; fractions, names already in the cookbook, and common servings and times are one tap away. Anything else can still be typed. Suggestions come only from a built-in list and cookbooks the person can see, and work with no AI model |
| BOOK-14 | Mistakes are easy to find | Every problem is explained beside its own box, and nothing typed is lost |
| BOOK-15 | Harmless text only | Invisible characters that could mislead a reader are removed on saving, also from a restored file. Accents, other alphabets and emoji stay |
| BOOK-16 | A cookbook cannot fill up the site | It holds at most 5,000 recipes, each with at most 300 ingredients and 300 steps, also when restoring or copying. The message says which limit was reached. Recipes saved before the limits stay readable and can still be edited |
| BOOK-17 | Scans cannot fill up the site | A recipe has at most 20, each of at most 4 MB. One person adds at most 1,000 a day, counting photos of dishes |
| BOOK-18 | See what someone cooks | Tapping a person's plate in a cookbook shows only their recipes, for guests too. More than six people are one tap further. The address does not contain the name |
| BOOK-19 | An empty cookbook is an invitation | It offers three ways to start: the dish everybody asks for, an old card, and a new tradition |

### Hosting

| ID | Requirement | Done when |
|---|---|---|
| HOST-1 | One app, the same features everywhere | The same tests pass on Vercel-style and Docker setups |
| HOST-2 | Choose the database | Changing settings, not code, switches it |
| HOST-3 | Choose where scans are kept | Changing settings, not code, switches it |
| HOST-4 | Choose the AI model, including free and local ones | Changing settings, not code, switches it |
| HOST-5 | Support for another service can be added | It takes one new adapter that passes the shared tests, with no change to pages or rules |
| HOST-6 | Wrong settings are caught early | The app names the setting to fix instead of failing later |
| HOST-7 | Can run with no outside service | Docker with SQLite, a local folder and a local model needs no outside account |
| HOST-8 | Limit AI use | The host can set how many imports each person may run per day, because the host pays |
| HOST-9 | All scans can be taken along | One command copies them to a folder, and back or to another service. It replaces and deletes nothing, and continues if it was stopped |

#### What the beta supports

| | In the beta | Planned, not built |
|---|---|---|
| **Database** | Postgres, SQLite | DynamoDB, MySQL |
| **Scans** | Vercel Blob, S3-compatible (AWS S3, Cloudflare R2, MinIO), local folder | Google Cloud Storage, Azure Blob |
| **AI model** | Anthropic; any OpenAI-compatible service (OpenAI, OpenRouter, Ollama and others); none | Services with their own format |

Two or more real choices in each row show that the design is extendible. A planned service is built when someone needs it.

## Qualities

| ID | Requirement |
|---|---|
| QUA-1 | Works from a 360 px wide phone up to a desktop, in light and dark mode |
| QUA-2 | Meets WCAG 2.1 AA: keyboard use, contrast, labels, 44 px touch targets |
| QUA-3 | Can run at no cost: on free hosting plans, or on a home server, with a free or local model |
| QUA-4 | One import holds up to 10 files and 22 MB |
| QUA-5 | An import finishes within 5 minutes on a hosted model; a local model may take longer on a home server |

## Not planned for the cookbook releases

Menus and buttons in languages other than English, importing from web links, a public API, meal planning and shopping lists (see the roadmap), nutrition, scaling quantities, comments and ratings, offline use, sign-in with Google or similar, email messages, public sign-up, keeping copied recipes in step, a full history of edits, and plugins installed while the app is running.

## Roadmap

The app is in **beta** until 1.0.0, which is a long way off. The first release is 0.1.0. Any 0.x release may bring breaking changes, within the limits in [Development practices](3-development.md#releases).

The [milestones](https://github.com/thedude459/smorgasbook/milestones) say what each release brings and how far along it is. This document says what the app must do, whichever release brings it.

Later 0.x releases may bring a weekly plan and shopping list, meal suggestions, a public API, and perhaps the pantry. These get their own requirements before they are built. After 1.0.0, new features come as people suggest them, without breaking what is there.

**1.0.0 is ready when** several families have used the app for months, at least one of them not ours; upgrades have gone smoothly for several releases in a row; the settings, download format and adapter ports have stopped changing; and access rules have had an independent security review.

### Meal planning

[Meal Pilot](https://github.com/thedude459/meal-pilot) is an earlier project with these planning rules but no screens or accounts. Its rules, their tests and its feature specs are the starting point. Its recipes, family members, API and database code are replaced by this app's. It is archived once the useful parts are here.

What the weekly plan and shopping list have to solve:

- **Amounts.** Meal Pilot needs a number, a unit and a name for each ingredient; this app keeps the line as written. The written line stays the real recipe, and amounts for planning are worked out from it, for a person to correct.
- **Units.** Meal Pilot reports a conflict when units differ, such as cups and grams. Adding them up needs conversion.

Meal suggestions must never promise that a recipe is safe for someone with an allergy, because its tags could be wrong.

## Decisions

Settled:

| Decision | Why |
|---|---|
| Public project, MIT license | Simplest for others to use |
| Database, scan storage and AI model are the host's choice | One app fits Vercel, Docker and more |
| A host runs it for people they invite | No strangers to moderate or pay AI costs for |
| SQLite is the second database, beside Postgres | Docker then needs only one container |
| Start at 0.1.0 and stay in beta until 1.0.0 | Real use will teach us things, and we want room to change |
| Meal planning joins this app after the cookbook releases | It needs the same families and recipes; two apps would mean two sign-ins and constant syncing |
| Every family member can edit every family recipe | It is the family's cookbook |
| The look is a set table: a checked cloth, a plate for each person, and lingonberry for what can be pressed | It fits the name, feels warm, and a cookbook looks lively without photos. See [Design](4-design.md) |
| The project is called Smorgasbook | A *smörgåsbord* has a little of everything, from everyone at the table |
| Old wording is kept, with estimates beside it | The family wants its own recipe, but new cooks need help reading it |
| Copies, not links, between cookbooks | A personal recipe can never be changed by someone else, and a family keeps its recipes when a person leaves. The cost is making a correction twice |
| Only the host can create a password reset link | Whoever holds one could open that person's private cookbook, so family owners cannot |
