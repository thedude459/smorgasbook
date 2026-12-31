import { sql, type Kysely } from "kysely";
import { Migrator, type Migration } from "kysely/migration";
import type { Database } from "./schema";

/**
 * Every change ever made to the tables, in order of name.
 *
 * Once released, a migration is never edited: add a new one instead. They
 * must not use the types in `schema.ts`, which describe only the latest state.
 */
const migrations: Record<string, Migration> = {
  "0001_accounts_and_recipes": {
    async up(db: Kysely<unknown>) {
      await db.schema
        .createTable("site_setup")
        .addColumn("id", "text", (c) => c.primaryKey())
        .addColumn("done_at", "text", (c) => c.notNull())
        .execute();

      await db.schema
        .createTable("people")
        .addColumn("id", "text", (c) => c.primaryKey())
        .addColumn("name", "text", (c) => c.notNull())
        .addColumn("email", "text", (c) => c.notNull().unique())
        .addColumn("password_hash", "text", (c) => c.notNull())
        .addColumn("is_host", "integer", (c) => c.notNull())
        .addColumn("created_at", "text", (c) => c.notNull())
        .execute();

      await db.schema
        .createTable("families")
        .addColumn("id", "text", (c) => c.primaryKey())
        .addColumn("name", "text", (c) => c.notNull())
        .addColumn("created_at", "text", (c) => c.notNull())
        .execute();

      await db.schema
        .createTable("family_members")
        .addColumn("family_id", "text", (c) =>
          c.notNull().references("families.id").onDelete("cascade"),
        )
        .addColumn("person_id", "text", (c) =>
          c.notNull().references("people.id").onDelete("cascade"),
        )
        .addColumn("role", "text", (c) =>
          c.notNull().check(sql`role in ('owner', 'member')`),
        )
        .addPrimaryKeyConstraint("family_members_pk", [
          "family_id",
          "person_id",
        ])
        .execute();
      await db.schema
        .createIndex("family_members_person")
        .on("family_members")
        .column("person_id")
        .execute();

      await db.schema
        .createTable("cookbooks")
        .addColumn("id", "text", (c) => c.primaryKey())
        .addColumn("name", "text", (c) => c.notNull())
        .addColumn("person_id", "text", (c) =>
          c.unique().references("people.id").onDelete("cascade"),
        )
        .addColumn("family_id", "text", (c) =>
          c.unique().references("families.id").onDelete("cascade"),
        )
        .addCheckConstraint(
          "cookbooks_one_owner",
          sql`(person_id is null) <> (family_id is null)`,
        )
        .execute();

      // People are not referenced: a recipe outlives the account that added it.
      await db.schema
        .createTable("recipes")
        .addColumn("id", "text", (c) => c.primaryKey())
        .addColumn("cookbook_id", "text", (c) =>
          c.notNull().references("cookbooks.id").onDelete("cascade"),
        )
        .addColumn("content", "text", (c) => c.notNull())
        .addColumn("added_by", "text", (c) => c.notNull())
        .addColumn("added_at", "text", (c) => c.notNull())
        .addColumn("changed_by", "text", (c) => c.notNull())
        .addColumn("changed_at", "text", (c) => c.notNull())
        .addColumn("version", "integer", (c) => c.notNull())
        .addColumn("deleted_at", "text")
        .addColumn("copied_from", "text")
        .execute();
      await db.schema
        .createIndex("recipes_cookbook")
        .on("recipes")
        .column("cookbook_id")
        .execute();

      await db.schema
        .createTable("sessions")
        .addColumn("token_hash", "text", (c) => c.primaryKey())
        .addColumn("person_id", "text", (c) =>
          c.notNull().references("people.id").onDelete("cascade"),
        )
        .addColumn("expires_at", "text", (c) => c.notNull())
        .execute();
      await db.schema
        .createIndex("sessions_person")
        .on("sessions")
        .column("person_id")
        .execute();

      await db.schema
        .createTable("password_resets")
        .addColumn("token_hash", "text", (c) => c.primaryKey())
        .addColumn("person_id", "text", (c) =>
          c.notNull().unique().references("people.id").onDelete("cascade"),
        )
        .addColumn("expires_at", "text", (c) => c.notNull())
        .execute();

      await db.schema
        .createTable("invitations")
        .addColumn("token_hash", "text", (c) => c.primaryKey())
        .addColumn("family_id", "text", (c) =>
          c.references("families.id").onDelete("cascade"),
        )
        .addColumn("created_by", "text", (c) =>
          c.notNull().references("people.id").onDelete("cascade"),
        )
        .addColumn("expires_at", "text", (c) => c.notNull())
        .execute();

      await db.schema
        .createTable("counters")
        .addColumn("key", "text", (c) => c.primaryKey())
        .addColumn("count", "integer", (c) => c.notNull())
        .addColumn("expires_at", "text", (c) => c.notNull())
        .execute();
    },
  },

  "0002_sessions_end_when_unused": {
    async up(db: Kysely<unknown>) {
      await db.schema
        .alterTable("sessions")
        .addColumn("ends_at", "text", (c) => c.notNull().defaultTo(""))
        .execute();
      // Until now a session had only one end, which use did not move.
      await sql`update sessions set ends_at = expires_at`.execute(db);
    },
  },

  "0003_share_links": {
    async up(db: Kysely<unknown>) {
      await db.schema
        .createTable("share_links")
        .addColumn("opens_id", "text", (c) => c.primaryKey())
        .addColumn("secret", "text", (c) => c.notNull().unique())
        .addColumn("cookbook_id", "text", (c) =>
          c.notNull().references("cookbooks.id").onDelete("cascade"),
        )
        .addColumn("recipe_id", "text", (c) =>
          c.references("recipes.id").onDelete("cascade"),
        )
        .addColumn("created_by", "text", (c) => c.notNull())
        .addColumn("created_at", "text", (c) => c.notNull())
        .execute();
      for (const column of ["cookbook_id", "recipe_id"]) {
        await db.schema
          .createIndex(`share_links_${column}`)
          .on("share_links")
          .column(column)
          .execute();
      }
    },
  },

  "0004_scans": {
    async up(db: Kysely<unknown>) {
      await db.schema
        .createTable("scans")
        .addColumn("id", "text", (c) => c.primaryKey())
        .addColumn("type", "text", (c) => c.notNull())
        .addColumn("added_at", "text", (c) => c.notNull())
        .execute();
      await db.schema
        .createTable("recipe_scans")
        .addColumn("recipe_id", "text", (c) =>
          c.notNull().references("recipes.id").onDelete("cascade"),
        )
        // Not "cascade": a scan that a recipe has cannot be discarded.
        .addColumn("scan_id", "text", (c) => c.notNull().references("scans.id"))
        .addPrimaryKeyConstraint("recipe_scans_key", ["recipe_id", "scan_id"])
        .execute();
      await db.schema
        .createIndex("recipe_scans_scan_id")
        .on("recipe_scans")
        .column("scan_id")
        .execute();
      await db.schema
        .createTable("discarded_scans")
        .addColumn("id", "text", (c) => c.primaryKey())
        .execute();
      await db.schema
        .alterTable("share_links")
        .addColumn("shows_scans", "integer", (c) => c.notNull().defaultTo(0))
        .execute();
    },
  },

  "0005_scan_hashes": {
    async up(db: Kysely<unknown>) {
      // A scan from before has none, and is only not recognised.
      await db.schema
        .alterTable("scans")
        .addColumn("hash", "text", (c) => c.notNull().defaultTo(""))
        .execute();
    },
  },

  "0006_dish_photos": {
    async up(db: Kysely<unknown>) {
      for (const column of ["photo_id", "photo_small_id"]) {
        // Not "cascade": a photo that a recipe has cannot be discarded.
        await db.schema
          .alterTable("recipes")
          .addColumn(column, "text", (c) => c.references("scans.id"))
          .execute();
        await db.schema
          .createIndex(`recipes_${column}`)
          .on("recipes")
          .column(column)
          .execute();
      }
    },
  },

  "0007_imports": {
    async up(db: Kysely<unknown>) {
      await db.schema
        .createTable("imports")
        .addColumn("id", "text", (c) => c.primaryKey())
        .addColumn("cookbook_id", "text", (c) =>
          c.notNull().references("cookbooks.id").onDelete("cascade"),
        )
        // Referenced, because nobody else can see it or finish it.
        .addColumn("added_by", "text", (c) =>
          c.notNull().references("people.id").onDelete("cascade"),
        )
        .addColumn("added_at", "text", (c) => c.notNull())
        .addColumn("progress", "text", (c) => c.notNull())
        .addColumn("version", "integer", (c) => c.notNull())
        .execute();
      for (const column of ["cookbook_id", "added_by"]) {
        await db.schema
          .createIndex(`imports_${column}`)
          .on("imports")
          .column(column)
          .execute();
      }
      await db.schema
        .createTable("import_scans")
        .addColumn("import_id", "text", (c) =>
          c.notNull().references("imports.id").onDelete("cascade"),
        )
        .addColumn("position", "integer", (c) => c.notNull())
        // Not "cascade": a scan that an import has cannot be discarded.
        .addColumn("scan_id", "text", (c) => c.notNull().references("scans.id"))
        .addPrimaryKeyConstraint("import_scans_key", ["import_id", "position"])
        .execute();
      await db.schema
        .createIndex("import_scans_scan_id")
        .on("import_scans")
        .column("scan_id")
        .execute();
    },
  },
  "0008_second_steps": {
    async up(db: Kysely<unknown>) {
      await db.schema
        .createTable("second_steps")
        .addColumn("person_id", "text", (c) =>
          c.primaryKey().references("people.id").onDelete("cascade"),
        )
        .addColumn("key", "text", (c) => c.notNull())
        .addColumn("last_step", "integer", (c) => c.notNull())
        .execute();
      await db.schema
        .createTable("backup_codes")
        .addColumn("person_id", "text", (c) =>
          c.notNull().references("second_steps.person_id").onDelete("cascade"),
        )
        .addColumn("code_hash", "text", (c) => c.notNull())
        .addPrimaryKeyConstraint("backup_codes_key", ["person_id", "code_hash"])
        .execute();
    },
  },
};

/**
 * Brings the tables up to date. Safe to run again.
 *
 * Kysely's own locks and transactions are not used: it does not lock SQLite,
 * and its lock on Postgres is unsafe through a connection pooler.
 *
 * @param db - in a transaction that keeps other copies of the app out until it
 * ends. The caller begins it, and undoes it if this throws.
 */
export async function migrate(db: Kysely<Database>): Promise<void> {
  const migrator = new Migrator({
    db,
    provider: { getMigrations: () => Promise.resolve(migrations) },
    // Kysely refuses this option when it can see the transaction itself.
    disableTransactions: !db.isTransaction,
  });
  const { error } = await migrator.migrateToLatest();
  if (error) throw error;
}
