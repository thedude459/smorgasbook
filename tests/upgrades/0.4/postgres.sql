
SELECT pg_catalog.set_config('search_path', '', false);
CREATE TABLE public.backup_codes (
    person_id text NOT NULL,
    code_hash text NOT NULL
);
CREATE TABLE public.cookbooks (
    id text NOT NULL,
    name text NOT NULL,
    person_id text,
    family_id text,
    CONSTRAINT cookbooks_one_owner CHECK (((person_id IS NULL) <> (family_id IS NULL)))
);
CREATE TABLE public.counters (
    key text NOT NULL,
    count integer NOT NULL,
    expires_at text NOT NULL
);
CREATE TABLE public.discarded_scans (
    id text NOT NULL
);
CREATE TABLE public.families (
    id text NOT NULL,
    name text NOT NULL,
    created_at text NOT NULL
);
CREATE TABLE public.family_members (
    family_id text NOT NULL,
    person_id text NOT NULL,
    role text NOT NULL,
    CONSTRAINT family_members_role_check CHECK ((role = ANY (ARRAY['owner'::text, 'member'::text])))
);
CREATE TABLE public.import_scans (
    import_id text NOT NULL,
    "position" integer NOT NULL,
    scan_id text NOT NULL
);
CREATE TABLE public.imports (
    id text NOT NULL,
    cookbook_id text NOT NULL,
    added_by text NOT NULL,
    added_at text NOT NULL,
    progress text NOT NULL,
    version integer NOT NULL
);
CREATE TABLE public.invitations (
    token_hash text NOT NULL,
    family_id text,
    created_by text NOT NULL,
    expires_at text NOT NULL
);
CREATE TABLE public.kysely_migration (
    name character varying(255) NOT NULL,
    "timestamp" character varying(255) NOT NULL
);
CREATE TABLE public.kysely_migration_lock (
    id character varying(255) NOT NULL,
    is_locked integer DEFAULT 0 NOT NULL
);
CREATE TABLE public.password_resets (
    token_hash text NOT NULL,
    person_id text NOT NULL,
    expires_at text NOT NULL
);
CREATE TABLE public.people (
    id text NOT NULL,
    name text NOT NULL,
    email text NOT NULL,
    password_hash text NOT NULL,
    is_host integer NOT NULL,
    created_at text NOT NULL
);
CREATE TABLE public.recipe_scans (
    recipe_id text NOT NULL,
    scan_id text NOT NULL
);
CREATE TABLE public.recipes (
    id text NOT NULL,
    cookbook_id text NOT NULL,
    content text NOT NULL,
    added_by text NOT NULL,
    added_at text NOT NULL,
    changed_by text NOT NULL,
    changed_at text NOT NULL,
    version integer NOT NULL,
    deleted_at text,
    copied_from text,
    photo_id text,
    photo_small_id text
);
CREATE TABLE public.scans (
    id text NOT NULL,
    type text NOT NULL,
    added_at text NOT NULL,
    hash text DEFAULT ''::text NOT NULL
);
CREATE TABLE public.second_steps (
    person_id text NOT NULL,
    key text NOT NULL,
    last_step integer NOT NULL
);
CREATE TABLE public.sessions (
    token_hash text NOT NULL,
    person_id text NOT NULL,
    expires_at text NOT NULL,
    ends_at text DEFAULT ''::text NOT NULL
);
CREATE TABLE public.share_links (
    opens_id text NOT NULL,
    secret text NOT NULL,
    cookbook_id text NOT NULL,
    recipe_id text,
    created_by text NOT NULL,
    created_at text NOT NULL,
    shows_scans integer DEFAULT 0 NOT NULL
);
CREATE TABLE public.site_setup (
    id text NOT NULL,
    done_at text NOT NULL
);
INSERT INTO public.backup_codes VALUES ('host', 'not used');
INSERT INTO public.cookbooks VALUES ('host-book', 'The book of host', 'host', NULL);
INSERT INTO public.cookbooks VALUES ('member-book', 'The book of member', 'member', NULL);
INSERT INTO public.cookbooks VALUES ('family-book', 'The Test cookbook', NULL, 'family');
INSERT INTO public.counters VALUES ('counter', 1, '2099-01-01T00:00:00.000Z');
INSERT INTO public.discarded_scans VALUES ('unused');
INSERT INTO public.families VALUES ('family', 'The Test family', '2026-03-01T12:00:00.000Z');
INSERT INTO public.family_members VALUES ('family', 'host', 'owner');
INSERT INTO public.family_members VALUES ('family', 'member', 'member');
INSERT INTO public.import_scans VALUES ('import', 0, 'card');
INSERT INTO public.import_scans VALUES ('import', 1, 'dark');
INSERT INTO public.imports VALUES ('import', 'family-book', 'member', '2026-03-01T12:00:00.000Z', '{"kind":"read","recipes":[{"id":"pie","content":{"title":"Pie","fromPerson":"","description":"","servings":"","prepTime":"","cookTime":"","ingredients":["1½ cups peas"],"steps":[],"notes":"","tags":[],"language":"","unsure":[{"field":"ingredients","text":"1½ cups peas","otherReadings":["1¼ cups peas"],"place":{"scanId":"card","top":20,"bottom":30,"left":5,"right":95}}]},"scanIds":["card"],"isSaved":false}],"unreadable":[{"scanId":"dark","problem":"too-dark"}]}', 1);
INSERT INTO public.invitations VALUES ('not used yet', 'family', 'host', '2099-01-01T00:00:00.000Z');
INSERT INTO public.kysely_migration VALUES ('0001_accounts_and_recipes', '2027-01-01T14:43:21.776Z');
INSERT INTO public.kysely_migration VALUES ('0002_sessions_end_when_unused', '2027-01-01T14:43:21.777Z');
INSERT INTO public.kysely_migration VALUES ('0003_share_links', '2027-01-01T14:43:21.782Z');
INSERT INTO public.kysely_migration VALUES ('0004_scans', '2027-01-01T14:43:21.789Z');
INSERT INTO public.kysely_migration VALUES ('0005_scan_hashes', '2027-01-01T14:43:21.790Z');
INSERT INTO public.kysely_migration VALUES ('0006_dish_photos', '2027-01-01T14:43:21.793Z');
INSERT INTO public.kysely_migration VALUES ('0007_imports', '2027-01-01T14:43:21.801Z');
INSERT INTO public.kysely_migration VALUES ('0008_second_steps', '2027-01-01T14:43:21.807Z');
INSERT INTO public.kysely_migration_lock VALUES ('migration_lock', 0);
INSERT INTO public.password_resets VALUES ('reset', 'member', '2099-01-01T00:00:00.000Z');
INSERT INTO public.people VALUES ('host', 'Test host', 'host@example.com', 'made-up hash of host', 1, '2026-03-01T12:00:00.000Z');
INSERT INTO public.people VALUES ('member', 'Test member', 'member@example.com', 'made-up hash of member', 0, '2026-03-01T12:00:00.000Z');
INSERT INTO public.recipe_scans VALUES ('soup', 'front');
INSERT INTO public.recipe_scans VALUES ('soup', 'back');
INSERT INTO public.recipes VALUES ('copy', 'member-book', '{"title":"Crème d''Ærtesuppe 🥣","fromPerson":"Grandma Test","description":"She called it \"the good one\".\nWe never asked why; 100% true.","servings":"4 to 6","prepTime":"a while","cookTime":"until done","ingredients":["# For the soup","1½ cups peas","a pinch of salt"],"steps":["Soak\\rinse the peas.","Cook them."],"notes":"Better the next day","tags":["soup","winter"],"language":"sv","unsure":[{"field":"ingredients","text":"1½ cups peas","otherReadings":["1¼ cups peas"],"place":{"scanId":"front","top":20,"bottom":30,"left":5,"right":95}}]}', 'member', '2026-03-01T12:00:00.000Z', 'host', '2026-03-01T12:00:00.000Z', 3, NULL, 'soup', NULL, NULL);
INSERT INTO public.recipes VALUES ('plain', 'family-book', '{"title":"Only a title","fromPerson":"","description":"","servings":"","prepTime":"","cookTime":"","ingredients":[],"steps":[],"notes":"","tags":[],"language":"","unsure":[]}', 'member', '2026-03-01T12:00:00.000Z', 'host', '2026-03-01T12:00:00.000Z', 1, NULL, NULL, NULL, NULL);
INSERT INTO public.recipes VALUES ('deleted', 'family-book', '{"title":"Only a title","fromPerson":"","description":"","servings":"","prepTime":"","cookTime":"","ingredients":[],"steps":[],"notes":"","tags":[],"language":"","unsure":[]}', 'member', '2026-03-01T12:00:00.000Z', 'host', '2026-03-01T12:00:00.000Z', 3, '2026-03-01T12:00:00.000Z', NULL, NULL, NULL);
INSERT INTO public.recipes VALUES ('soup', 'family-book', '{"title":"Crème d''Ærtesuppe 🥣","fromPerson":"Grandma Test","description":"She called it \"the good one\".\nWe never asked why; 100% true.","servings":"4 to 6","prepTime":"a while","cookTime":"until done","ingredients":["# For the soup","1½ cups peas","a pinch of salt"],"steps":["Soak\\rinse the peas.","Cook them."],"notes":"Better the next day","tags":["soup","winter"],"language":"sv","unsure":[{"field":"ingredients","text":"1½ cups peas","otherReadings":["1¼ cups peas"],"place":{"scanId":"front","top":20,"bottom":30,"left":5,"right":95}}]}', 'member', '2026-03-01T12:00:00.000Z', 'host', '2026-03-01T12:00:00.000Z', 3, NULL, NULL, 'photo', 'small');
INSERT INTO public.scans VALUES ('front', 'image/jpeg', '2026-03-01T12:00:00.000Z', 'hash of front');
INSERT INTO public.scans VALUES ('back', 'application/pdf', '2026-03-01T12:00:00.000Z', 'hash of back');
INSERT INTO public.scans VALUES ('photo', 'image/jpeg', '2026-03-01T12:00:00.000Z', 'hash of photo');
INSERT INTO public.scans VALUES ('small', 'image/jpeg', '2026-03-01T12:00:00.000Z', 'hash of small');
INSERT INTO public.scans VALUES ('card', 'image/jpeg', '2026-03-01T12:00:00.000Z', 'hash of card');
INSERT INTO public.scans VALUES ('dark', 'image/jpeg', '2026-03-01T12:00:00.000Z', 'hash of dark');
INSERT INTO public.second_steps VALUES ('host', 'made-up key', 1);
INSERT INTO public.sessions VALUES ('session', 'member', '2099-01-01T00:00:00.000Z', '2099-01-01T00:00:00.000Z');
INSERT INTO public.share_links VALUES ('family-book', 'made-up secret null', 'family-book', NULL, 'host', '2026-03-01T12:00:00.000Z', 0);
INSERT INTO public.share_links VALUES ('soup', 'made-up secret soup', 'family-book', 'soup', 'host', '2026-03-01T12:00:00.000Z', 1);
INSERT INTO public.site_setup VALUES ('host', '2026-03-01T12:00:00.000Z');
ALTER TABLE ONLY public.backup_codes
    ADD CONSTRAINT backup_codes_key PRIMARY KEY (person_id, code_hash);
ALTER TABLE ONLY public.cookbooks
    ADD CONSTRAINT cookbooks_family_id_key UNIQUE (family_id);
ALTER TABLE ONLY public.cookbooks
    ADD CONSTRAINT cookbooks_person_id_key UNIQUE (person_id);
ALTER TABLE ONLY public.cookbooks
    ADD CONSTRAINT cookbooks_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.counters
    ADD CONSTRAINT counters_pkey PRIMARY KEY (key);
ALTER TABLE ONLY public.discarded_scans
    ADD CONSTRAINT discarded_scans_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.families
    ADD CONSTRAINT families_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.family_members
    ADD CONSTRAINT family_members_pk PRIMARY KEY (family_id, person_id);
ALTER TABLE ONLY public.import_scans
    ADD CONSTRAINT import_scans_key PRIMARY KEY (import_id, "position");
ALTER TABLE ONLY public.imports
    ADD CONSTRAINT imports_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.invitations
    ADD CONSTRAINT invitations_pkey PRIMARY KEY (token_hash);
ALTER TABLE ONLY public.kysely_migration_lock
    ADD CONSTRAINT kysely_migration_lock_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.kysely_migration
    ADD CONSTRAINT kysely_migration_pkey PRIMARY KEY (name);
ALTER TABLE ONLY public.password_resets
    ADD CONSTRAINT password_resets_person_id_key UNIQUE (person_id);
ALTER TABLE ONLY public.password_resets
    ADD CONSTRAINT password_resets_pkey PRIMARY KEY (token_hash);
ALTER TABLE ONLY public.people
    ADD CONSTRAINT people_email_key UNIQUE (email);
ALTER TABLE ONLY public.people
    ADD CONSTRAINT people_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.recipe_scans
    ADD CONSTRAINT recipe_scans_key PRIMARY KEY (recipe_id, scan_id);
ALTER TABLE ONLY public.recipes
    ADD CONSTRAINT recipes_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.scans
    ADD CONSTRAINT scans_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.second_steps
    ADD CONSTRAINT second_steps_pkey PRIMARY KEY (person_id);
ALTER TABLE ONLY public.sessions
    ADD CONSTRAINT sessions_pkey PRIMARY KEY (token_hash);
ALTER TABLE ONLY public.share_links
    ADD CONSTRAINT share_links_pkey PRIMARY KEY (opens_id);
ALTER TABLE ONLY public.share_links
    ADD CONSTRAINT share_links_secret_key UNIQUE (secret);
ALTER TABLE ONLY public.site_setup
    ADD CONSTRAINT site_setup_pkey PRIMARY KEY (id);
CREATE INDEX family_members_person ON public.family_members USING btree (person_id);
CREATE INDEX import_scans_scan_id ON public.import_scans USING btree (scan_id);
CREATE INDEX imports_added_by ON public.imports USING btree (added_by);
CREATE INDEX imports_cookbook_id ON public.imports USING btree (cookbook_id);
CREATE INDEX recipe_scans_scan_id ON public.recipe_scans USING btree (scan_id);
CREATE INDEX recipes_cookbook ON public.recipes USING btree (cookbook_id);
CREATE INDEX recipes_photo_id ON public.recipes USING btree (photo_id);
CREATE INDEX recipes_photo_small_id ON public.recipes USING btree (photo_small_id);
CREATE INDEX sessions_person ON public.sessions USING btree (person_id);
CREATE INDEX share_links_cookbook_id ON public.share_links USING btree (cookbook_id);
CREATE INDEX share_links_recipe_id ON public.share_links USING btree (recipe_id);
ALTER TABLE ONLY public.backup_codes
    ADD CONSTRAINT backup_codes_person_id_fkey FOREIGN KEY (person_id) REFERENCES public.second_steps(person_id) ON DELETE CASCADE;
ALTER TABLE ONLY public.cookbooks
    ADD CONSTRAINT cookbooks_family_id_fkey FOREIGN KEY (family_id) REFERENCES public.families(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.cookbooks
    ADD CONSTRAINT cookbooks_person_id_fkey FOREIGN KEY (person_id) REFERENCES public.people(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.family_members
    ADD CONSTRAINT family_members_family_id_fkey FOREIGN KEY (family_id) REFERENCES public.families(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.family_members
    ADD CONSTRAINT family_members_person_id_fkey FOREIGN KEY (person_id) REFERENCES public.people(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.import_scans
    ADD CONSTRAINT import_scans_import_id_fkey FOREIGN KEY (import_id) REFERENCES public.imports(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.import_scans
    ADD CONSTRAINT import_scans_scan_id_fkey FOREIGN KEY (scan_id) REFERENCES public.scans(id);
ALTER TABLE ONLY public.imports
    ADD CONSTRAINT imports_added_by_fkey FOREIGN KEY (added_by) REFERENCES public.people(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.imports
    ADD CONSTRAINT imports_cookbook_id_fkey FOREIGN KEY (cookbook_id) REFERENCES public.cookbooks(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.invitations
    ADD CONSTRAINT invitations_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.people(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.invitations
    ADD CONSTRAINT invitations_family_id_fkey FOREIGN KEY (family_id) REFERENCES public.families(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.password_resets
    ADD CONSTRAINT password_resets_person_id_fkey FOREIGN KEY (person_id) REFERENCES public.people(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.recipe_scans
    ADD CONSTRAINT recipe_scans_recipe_id_fkey FOREIGN KEY (recipe_id) REFERENCES public.recipes(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.recipe_scans
    ADD CONSTRAINT recipe_scans_scan_id_fkey FOREIGN KEY (scan_id) REFERENCES public.scans(id);
ALTER TABLE ONLY public.recipes
    ADD CONSTRAINT recipes_cookbook_id_fkey FOREIGN KEY (cookbook_id) REFERENCES public.cookbooks(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.recipes
    ADD CONSTRAINT recipes_photo_id_fkey FOREIGN KEY (photo_id) REFERENCES public.scans(id);
ALTER TABLE ONLY public.recipes
    ADD CONSTRAINT recipes_photo_small_id_fkey FOREIGN KEY (photo_small_id) REFERENCES public.scans(id);
ALTER TABLE ONLY public.second_steps
    ADD CONSTRAINT second_steps_person_id_fkey FOREIGN KEY (person_id) REFERENCES public.people(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.sessions
    ADD CONSTRAINT sessions_person_id_fkey FOREIGN KEY (person_id) REFERENCES public.people(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.share_links
    ADD CONSTRAINT share_links_cookbook_id_fkey FOREIGN KEY (cookbook_id) REFERENCES public.cookbooks(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.share_links
    ADD CONSTRAINT share_links_recipe_id_fkey FOREIGN KEY (recipe_id) REFERENCES public.recipes(id) ON DELETE CASCADE;
