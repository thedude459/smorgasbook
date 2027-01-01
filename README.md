# Smorgasbook

[![Checks](https://github.com/thedude459/smorgasbook/actions/workflows/checks.yml/badge.svg?branch=main)](https://github.com/thedude459/smorgasbook/actions/workflows/checks.yml)
[![Security](https://github.com/thedude459/smorgasbook/actions/workflows/security.yml/badge.svg?branch=main)](https://github.com/thedude459/smorgasbook/actions/workflows/security.yml)
[![Docker](https://github.com/thedude459/smorgasbook/actions/workflows/docker.yml/badge.svg?branch=main)](https://github.com/thedude459/smorgasbook/actions/workflows/docker.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

**An open source, self-hosted family cookbook.** People keep a private cookbook each, and families build shared ones together. It runs on Vercel or in Docker, on Postgres or SQLite.

**[Look inside a sample cookbook](https://smorgasbook.vercel.app/shared/eLl-xb34mh7V-FhYs-qRCFVC_la_s_qIZyZPdvyfNW8)**, or read the **[website](https://thedude459.github.io/smorgasbook/)** for features, how-to and hosting guides.

<img src="website/src/assets/cookbook.png" width="400" alt="A family's cookbook, with a plate for each person whose recipes are in it">

> **Beta.** Any 0.x release may bring breaking changes, but never lost recipes.

## Features

| | |
|---|---|
| **Accounts** | One-time invitations, passwords hashed with scrypt, sessions that can be ended at once, codes from an authenticator app for the host. No email service needed |
| **Families** | Shared cookbooks with owners and members |
| **Recipes** | Write, edit, copy, print, delete and restore. An edit never overwrites someone else's |
| **Scans and photos** | Photos and PDFs of the original card, and a photo of the dish, in a folder, S3 or Vercel Blob. Location and other metadata are removed from photos |
| **Import** | An AI model of the host's choice reads photos and PDFs of old cards, and someone checks the result beside the photo. Works without one too |
| **Share links** | Guests read a recipe or a cookbook without an account, until the link is turned off |
| **Export and restore** | A cookbook as one HTML file with [schema.org](https://schema.org/Recipe) data inside, or a zip file with its photos and scans |
| **Hosting** | Vercel or Docker, Postgres or SQLite, chosen by settings |

Planned: search, and unit conversions. The [milestones](https://github.com/thedude459/smorgasbook/milestones) say what comes when.

## Quick start

You need Node.js 24.

```sh
git clone https://github.com/thedude459/smorgasbook.git
cd smorgasbook
npm ci
cat > .env.local <<EOF
DATABASE_URL=file:/tmp/cookbook.db
SITE_URL=http://localhost:3000
SETUP_CODE=$(openssl rand -hex 16)
EOF
npm run dev
```

Open <http://localhost:3000/setup> and create the first account with the setup code from `.env.local`. The database is created and upgraded by itself.

To host it for real, see the guides for [Docker](https://thedude459.github.io/smorgasbook/host/docker/) and [Vercel](https://thedude459.github.io/smorgasbook/host/vercel/), and [every setting](https://thedude459.github.io/smorgasbook/host/settings/).

## How it is built

TypeScript, Next.js and React, with Kysely for SQL and Zod for checking input. The code uses ports and adapters, and ESLint enforces which folder may use which:

```text
src/
├── core/       Rules and ports. No framework, no database
├── adapters/   Postgres, SQLite and in-memory data stores
├── config/     Reads settings and picks the adapters
├── ui/         Shared parts of pages
└── app/        Pages, actions and routes (Next.js)
```

The [website](website/) is a folder of its own with its own packages, so none of it reaches the app.

Every access decision is made in `src/core/access.ts`. Every data store passes the same contract tests.

## Development

| Command | Does |
|---|---|
| `npm run dev` | Runs the app at <http://localhost:3000> |
| `npm run check` | Layout, lint, unused code, types, tests with coverage, and build |
| `npm test` | Unit, access and contract tests |
| `npm run test:browser` | Playwright and accessibility tests, on the last build. Needs `npx playwright install chromium` once |

To work on the website, run `npm ci` and `npm run dev` in `website/`.

[AGENTS.md](AGENTS.md) explains testing against Postgres and the iPhone browser.

## Documentation

- **Spec:** [requirements](docs/spec/1-requirements.md), [architecture](docs/spec/2-architecture.md), [development practices](docs/spec/3-development.md) and [design](docs/spec/4-design.md)
- **[Decisions](docs/decisions/):** why things are as they are
- **[Changelog](CHANGELOG.md)** and [how releases are made](docs/releasing.md)

## Contributing

Issues and pull requests are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) first, and the [code of conduct](CODE_OF_CONDUCT.md). Report security problems [privately](SECURITY.md).

## The name

A *smörgåsbord* is a Swedish table with a bit of everything on it. This is the book of it.

## License

[MIT](LICENSE)
