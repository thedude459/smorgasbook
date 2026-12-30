
SELECT pg_catalog.set_config('search_path', '', false);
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
    copied_from text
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
    created_at text NOT NULL
);
CREATE TABLE public.site_setup (
    id text NOT NULL,
    done_at text NOT NULL
);
INSERT INTO public.cookbooks VALUES ('host-book', 'The book of host', 'host', NULL);
INSERT INTO public.cookbooks VALUES ('member-book', 'The book of member', 'member', NULL);
INSERT INTO public.cookbooks VALUES ('family-book', 'The Test cookbook', NULL, 'family');
INSERT INTO public.counters VALUES ('counter', 1, '2099-01-01T00:00:00.000Z');
INSERT INTO public.families VALUES ('family', 'The Test family', '2026-03-01T12:00:00.000Z');
INSERT INTO public.family_members VALUES ('family', 'host', 'owner');
INSERT INTO public.family_members VALUES ('family', 'member', 'member');
INSERT INTO public.invitations VALUES ('not used yet', 'family', 'host', '2099-01-01T00:00:00.000Z');
INSERT INTO public.kysely_migration VALUES ('0001_accounts_and_recipes', '2026-12-30T17:57:40.911Z');
INSERT INTO public.kysely_migration VALUES ('0002_sessions_end_when_unused', '2026-12-30T17:57:40.912Z');
INSERT INTO public.kysely_migration VALUES ('0003_share_links', '2026-12-30T17:57:40.917Z');
INSERT INTO public.kysely_migration_lock VALUES ('migration_lock', 0);
INSERT INTO public.password_resets VALUES ('reset', 'member', '2099-01-01T00:00:00.000Z');
INSERT INTO public.people VALUES ('host', 'Test host', 'host@example.com', 'made-up hash of host', 1, '2026-03-01T12:00:00.000Z');
INSERT INTO public.people VALUES ('member', 'Test member', 'member@example.com', 'made-up hash of member', 0, '2026-03-01T12:00:00.000Z');
INSERT INTO public.recipes VALUES ('soup', 'family-book', '{"title":"Crème d''Ærtesuppe 🥣","fromPerson":"Grandma Test","description":"She called it \"the good one\".\nWe never asked why; 100% true.","servings":"4 to 6","prepTime":"a while","cookTime":"until done","ingredients":["# For the soup","1½ cups peas","a pinch of salt"],"steps":["Soak\\rinse the peas.","Cook them."],"notes":"Better the next day","tags":["soup","winter"],"language":"sv"}', 'member', '2026-03-01T12:00:00.000Z', 'host', '2026-03-01T12:00:00.000Z', 3, NULL, NULL);
INSERT INTO public.recipes VALUES ('copy', 'member-book', '{"title":"Crème d''Ærtesuppe 🥣","fromPerson":"Grandma Test","description":"She called it \"the good one\".\nWe never asked why; 100% true.","servings":"4 to 6","prepTime":"a while","cookTime":"until done","ingredients":["# For the soup","1½ cups peas","a pinch of salt"],"steps":["Soak\\rinse the peas.","Cook them."],"notes":"Better the next day","tags":["soup","winter"],"language":"sv"}', 'member', '2026-03-01T12:00:00.000Z', 'host', '2026-03-01T12:00:00.000Z', 3, NULL, 'soup');
INSERT INTO public.recipes VALUES ('plain', 'family-book', '{"title":"Only a title","fromPerson":"","description":"","servings":"","prepTime":"","cookTime":"","ingredients":[],"steps":[],"notes":"","tags":[],"language":""}', 'member', '2026-03-01T12:00:00.000Z', 'host', '2026-03-01T12:00:00.000Z', 1, NULL, NULL);
INSERT INTO public.recipes VALUES ('deleted', 'family-book', '{"title":"Only a title","fromPerson":"","description":"","servings":"","prepTime":"","cookTime":"","ingredients":[],"steps":[],"notes":"","tags":[],"language":""}', 'member', '2026-03-01T12:00:00.000Z', 'host', '2026-03-01T12:00:00.000Z', 3, '2026-03-01T12:00:00.000Z', NULL);
INSERT INTO public.sessions VALUES ('session', 'member', '2099-01-01T00:00:00.000Z', '2099-01-01T00:00:00.000Z');
INSERT INTO public.share_links VALUES ('family-book', 'made-up secret null', 'family-book', NULL, 'host', '2026-03-01T12:00:00.000Z');
INSERT INTO public.share_links VALUES ('soup', 'made-up secret soup', 'family-book', 'soup', 'host', '2026-03-01T12:00:00.000Z');
INSERT INTO public.site_setup VALUES ('host', '2026-03-01T12:00:00.000Z');
ALTER TABLE ONLY public.cookbooks
    ADD CONSTRAINT cookbooks_family_id_key UNIQUE (family_id);
ALTER TABLE ONLY public.cookbooks
    ADD CONSTRAINT cookbooks_person_id_key UNIQUE (person_id);
ALTER TABLE ONLY public.cookbooks
    ADD CONSTRAINT cookbooks_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.counters
    ADD CONSTRAINT counters_pkey PRIMARY KEY (key);
ALTER TABLE ONLY public.families
    ADD CONSTRAINT families_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.family_members
    ADD CONSTRAINT family_members_pk PRIMARY KEY (family_id, person_id);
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
ALTER TABLE ONLY public.recipes
    ADD CONSTRAINT recipes_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.sessions
    ADD CONSTRAINT sessions_pkey PRIMARY KEY (token_hash);
ALTER TABLE ONLY public.share_links
    ADD CONSTRAINT share_links_pkey PRIMARY KEY (opens_id);
ALTER TABLE ONLY public.share_links
    ADD CONSTRAINT share_links_secret_key UNIQUE (secret);
ALTER TABLE ONLY public.site_setup
    ADD CONSTRAINT site_setup_pkey PRIMARY KEY (id);
CREATE INDEX family_members_person ON public.family_members USING btree (person_id);
CREATE INDEX recipes_cookbook ON public.recipes USING btree (cookbook_id);
CREATE INDEX sessions_person ON public.sessions USING btree (person_id);
CREATE INDEX share_links_cookbook_id ON public.share_links USING btree (cookbook_id);
CREATE INDEX share_links_recipe_id ON public.share_links USING btree (recipe_id);
ALTER TABLE ONLY public.cookbooks
    ADD CONSTRAINT cookbooks_family_id_fkey FOREIGN KEY (family_id) REFERENCES public.families(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.cookbooks
    ADD CONSTRAINT cookbooks_person_id_fkey FOREIGN KEY (person_id) REFERENCES public.people(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.family_members
    ADD CONSTRAINT family_members_family_id_fkey FOREIGN KEY (family_id) REFERENCES public.families(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.family_members
    ADD CONSTRAINT family_members_person_id_fkey FOREIGN KEY (person_id) REFERENCES public.people(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.invitations
    ADD CONSTRAINT invitations_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.people(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.invitations
    ADD CONSTRAINT invitations_family_id_fkey FOREIGN KEY (family_id) REFERENCES public.families(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.password_resets
    ADD CONSTRAINT password_resets_person_id_fkey FOREIGN KEY (person_id) REFERENCES public.people(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.recipes
    ADD CONSTRAINT recipes_cookbook_id_fkey FOREIGN KEY (cookbook_id) REFERENCES public.cookbooks(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.sessions
    ADD CONSTRAINT sessions_person_id_fkey FOREIGN KEY (person_id) REFERENCES public.people(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.share_links
    ADD CONSTRAINT share_links_cookbook_id_fkey FOREIGN KEY (cookbook_id) REFERENCES public.cookbooks(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.share_links
    ADD CONSTRAINT share_links_recipe_id_fkey FOREIGN KEY (recipe_id) REFERENCES public.recipes(id) ON DELETE CASCADE;
