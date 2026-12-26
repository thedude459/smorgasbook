# Smorgasbook

[![Checks](https://github.com/thedude459/smorgasbook/actions/workflows/checks.yml/badge.svg?branch=main)](https://github.com/thedude459/smorgasbook/actions/workflows/checks.yml)
[![Security](https://github.com/thedude459/smorgasbook/actions/workflows/security.yml/badge.svg?branch=main)](https://github.com/thedude459/smorgasbook/actions/workflows/security.yml)
[![Docker](https://github.com/thedude459/smorgasbook/actions/workflows/docker.yml/badge.svg?branch=main)](https://github.com/thedude459/smorgasbook/actions/workflows/docker.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

**An open source, self-hosted family cookbook.** People keep a private cookbook each, and families build shared ones together. It runs on Vercel or in Docker, on Postgres or SQLite.

> **Beta, before the first release (0.1.0).** Any 0.x release may bring breaking changes, but never lost recipes.

## Features

| | |
|---|---|
| **Accounts** | One-time invitations, passwords hashed with scrypt, sessions that can be ended at once. No email service needed |
| **Families** | Shared cookbooks with owners and members |
| **Recipes** | Write, edit, copy, delete and restore. An edit never overwrites someone else's |
| **Export and restore** | A cookbook as one HTML file, with [schema.org](https://schema.org/Recipe) data inside |
| **Hosting** | Vercel or Docker, Postgres or SQLite, chosen by settings |

Planned: share links for guests, scans and photos, importing from photos and PDFs with an AI model of your choice, search, and unit conversions. The [build order](docs/spec/3-development.md#build-order) says what comes when.

## Quick start

You need Node.js 24.

```sh
git clone https://github.com/thedude459/smorgasbook.git
cd smorgasbook
npm ci
cat > .env.local <<'EOF'
DATABASE_URL=file:/tmp/cookbook.db
SITE_URL=http://localhost:3000
SETUP_CODE=choose-16-or-more-characters
EOF
npm run dev
```

Open <http://localhost:3000/setup> and create the first account with the setup code. The database is created and upgraded by itself.

To host it for real, see the guides for [Docker](docs/hosting/docker.md) and [Vercel](docs/hosting/vercel.md).

## Settings

| Variable | Value |
|---|---|
| `DATABASE_URL` | `postgres://…`, or `file:/data/cookbook.db` for SQLite. Vercel needs Postgres |
| `SITE_URL` | The site's address. Must be `https://`, except on localhost. Worked out by itself on Vercel |
| `SETUP_CODE` | Creates the host's account, once, at `/setup`. At least 16 random characters |
| `BEHIND_PROXY` | `yes` if a proxy you trust reports visitors' addresses. Always so on Vercel |

A wrong or missing setting is named in the log and on the page.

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

Every access decision is made in `src/core/access.ts`. Every data store passes the same contract tests.

## Development

| Command | Does |
|---|---|
| `npm run dev` | Runs the app at <http://localhost:3000> |
| `npm run check` | Layout, lint, unused code, types, tests with coverage, and build |
| `npm test` | Unit, access and contract tests |
| `npm run test:browser` | Playwright and accessibility tests, on the last build. Needs `npx playwright install chromium` once |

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
