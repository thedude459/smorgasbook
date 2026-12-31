/**
 * The tables, as both Postgres and SQLite hold them.
 *
 * Only text and whole numbers are used, because the two agree on those. Dates
 * are ISO 8601 text in UTC, which sorts in time order.
 */
export interface Database {
  site_setup: { id: string; done_at: string };
  people: {
    id: string;
    name: string;
    email: string;
    password_hash: string;
    is_host: number;
    created_at: string;
  };
  families: { id: string; name: string; created_at: string };
  family_members: { family_id: string; person_id: string; role: string };
  cookbooks: {
    id: string;
    name: string;
    person_id: string | null;
    family_id: string | null;
  };
  recipes: {
    id: string;
    cookbook_id: string;
    /** JSON of the recipe's content. */
    content: string;
    added_by: string;
    added_at: string;
    changed_by: string;
    changed_at: string;
    version: number;
    deleted_at: string | null;
    copied_from: string | null;
    /** Of the dish, in `scans`, as is its small copy. */
    photo_id: string | null;
    photo_small_id: string | null;
  };
  /** Every file in the scan store, also while no recipe has it. */
  scans: { id: string; type: string; added_at: string; hash: string };
  /** A copied recipe has the same scans as the first one. */
  recipe_scans: { recipe_id: string; scan_id: string };
  imports: {
    id: string;
    cookbook_id: string;
    added_by: string;
    added_at: string;
    /** JSON of how far it is, with what was read. */
    progress: string;
    version: number;
  };
  /** The pages of an import, in the order of `position`. */
  import_scans: { import_id: string; position: number; scan_id: string };
  /** Files to delete, which nothing can get again. */
  discarded_scans: { id: string };
  sessions: {
    token_hash: string;
    person_id: string;
    expires_at: string;
    ends_at: string;
  };
  second_steps: { person_id: string; key: string; last_step: number };
  /** Those that were not used yet. */
  backup_codes: { person_id: string; code_hash: string };
  password_resets: {
    token_hash: string;
    person_id: string;
    expires_at: string;
  };
  invitations: {
    token_hash: string;
    family_id: string | null;
    created_by: string;
    expires_at: string;
  };
  share_links: {
    /** The recipe or cookbook it opens, so that each has one link at most. */
    opens_id: string;
    secret: string;
    cookbook_id: string;
    recipe_id: string | null;
    shows_scans: number;
    created_by: string;
    created_at: string;
  };
  counters: { key: string; count: number; expires_at: string };
}
