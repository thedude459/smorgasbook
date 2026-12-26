# 2. One data store for all SQL databases

Date: 2026-12-26

## Situation

The first release supports Postgres and SQLite. They could each have their own queries, or share them.

## Decision

They share one set of queries and one list of migrations, written with Kysely. Each adapter only opens its database, prepares it, and recognises its own "cannot be reached" errors.

To make sharing possible:

- Columns hold only text and whole numbers. Dates are ISO 8601 text in UTC, and yes or no is 1 or 0.
- A recipe's content is one JSON text, checked when it is read. New fields have defaults, so older recipes stay readable without a migration.
- A family is locked by writing to its row, which works the same way in both.
- The app sorts lists, because databases order letters differently.

Migrations run when the store is opened, all or nothing. Each adapter keeps other copies of the app out while they run. We do not use Kysely's own lock: SQLite has none, and on Postgres it belongs to a connection, which is unsafe when a pooler such as Neon's shares connections between copies of the app.

## Consequences

- Another SQL database, such as MySQL, needs little code. It must support `returning` and `on conflict`, or the shared queries must change.
- We cannot use features of only one database, such as Postgres text search, without a separate path.
- An older version of the app refuses to open a database that a newer one has upgraded.
