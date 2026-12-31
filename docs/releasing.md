# Releasing

For the maintainer. [Release Please](https://github.com/googleapis/release-please) works out the version and the changelog from the titles of merged pull requests. [Decision 4](decisions/0004-release-please.md) says why. The [notes](#write-the-release-notes) above that list are written by hand, before step 3.

## Make a release

1. Release Please keeps a pull request open named `chore(main): release X.Y.Z`. It appears after the first `feat` or `fix` since the last release, and updates itself. An update that Dependabot merged by itself is picked up with the next merge. If it cannot wait, such as a security fix, open [Release Please](https://github.com/thedude459/smorgasbook/actions/workflows/release-please.yml) and choose **Run workflow** on `main`.
2. Check that the release is [ready](spec/3-development.md#build-order) and that its [milestone](https://github.com/thedude459/smorgasbook/milestones) has no open issues left, and read the changelog in that pull request. To change a line, edit the merged pull request it came from, as described below. Edits to the release pull request itself are overwritten.
3. Merge it. Release Please creates the tag and a GitHub release, marked as a pre-release until 1.0.0.
4. [Publish](../.github/workflows/publish.yml) then builds, scans and signs the Docker image for amd64 and arm64, starts the published image the way a host would, and moves the `release` branch. That updates sites on Vercel that follow it. If anything fails, the branch stays where it is: fix the cause and re-run it, or release a fix. If `check` is what failed, the image is already public, so be quick.
5. Close the milestone.

[Website](../.github/workflows/website.yml) publishes the documentation at the same time. To correct a page between releases, merge the change and start that workflow by hand on `main`, unless `main` already describes something unreleased.

## Write the release notes

The changelog lists every change, in the words of our pull requests. The notes say what matters to someone who runs a copy or builds on it, with what they must do first. That order comes from [how to write release notes](https://drewdevault.com/2021/05/19/How-to-write-release-notes.html).

1. Copy [the template](releases/template.md) to `docs/releases/X.Y.Z.md`, with the version from the release pull request. [0.3.0](releases/0.3.0.md) is an example.
2. Fill it in. To find what a host must do, compare with the last release: `git diff vA.B.C origin/main -- src/config docker src/adapters/data/sql/migrations.ts`. After a new migration, an older version refuses to open the database.
3. Take known problems from the open issues, but never a security problem that is not public yet.
4. For a new minor version, also [keep a database](#keep-a-database-of-the-release) of it.
5. Merge it with a title such as `docs: write the notes for 0.3.0`.

The release pull request fails `checks` until these are on `main`. If its version changes, rename them.

Publish puts the notes at the top of the GitHub release, then everyone who had a pull request merged since the last release and who is new, then [how to update and check the image](releases/after.md), then the changelog. To correct them later, merge the change to the file, then run this on `main`, signed in with `gh`. It replaces the notes, so repeating it is safe:

```bash
docs/releases/add.sh vX.Y.Z
```

## Keep a database of the release

[`tests/upgrades/`](../tests/upgrades) has a small made-up site from every minor release, for SQLite and Postgres, and what was in it. Every pull request upgrades them all, and fails if anything is lost or the tables differ from those of a new site.

Do this last, when nothing that is still to be merged changes the database. It needs `pg_dump`, not older than the Postgres server:

1. If the release keeps something new, add it to [`filled-site.ts`](../tests/upgrades/filled-site.ts).
2. On an up-to-date `main`, with the version you are about to release:

   ```bash
   SAVE_RELEASE=0.3 TEST_POSTGRES_URL=postgres://postgres:postgres@localhost:5432/postgres npx vitest run tests/upgrades
   ```

Never change a folder after its release: the databases that people have do not change either.

## Before and after

Before merging the release pull request:

- [ ] Every check on it has passed
- [ ] The notes say what to do before updating, or that there is nothing to do
- [ ] The kept database has every migration of this release
- [ ] The website describes this release: its pages, settings and screenshots. `npm run pictures` takes them all again. The QR code differs each time

After Publish and Website have finished:

- [ ] The [release](https://github.com/thedude459/smorgasbook/releases) shows the notes, and its links work
- [ ] The [demo](https://smorgasbook.vercel.app/) runs the new version, you can sign in, and its [sample cookbook](https://smorgasbook.vercel.app/shared/eLl-xb34mh7V-FhYs-qRCFVC_la_s_qIZyZPdvyfNW8) opens without an account. If that link ever changes, replace it here, in the README and on the website
- [ ] The milestone is closed

## If a release is bad

Do not delete a release or its tag, or move the tag: people may already have it. Release a fix instead.

1. Say so at the top of its notes: what goes wrong, and whether to wait or go back.
2. Merge the fix as `fix: …`. Release Please then proposes the next version. Release it as usual.
3. If the demo is broken meanwhile, open the last good deployment in Vercel and choose **Instant Rollback**.

For a security problem, follow [SECURITY.md](../SECURITY.md) first, and publish the details only once the fix is out. Say so at the top of the notes, as the template shows.

## Correct a line in the changelog

Add this to the description of the merged pull request. Release Please uses it in place of the title the next time something is merged to `main`, or when you re-run its last workflow run:

```text
BEGIN_COMMIT_OVERRIDE
feat: print a recipe on one page
END_COMMIT_OVERRIDE
```

Several lines, with an empty line between them, become several entries.

## Set it up

Needed once for the repository. Until step 4 is done, the workflow is skipped.

1. **Pull request titles.** Settings → General → Pull Requests → Allow squash merging → default commit message: **Pull request title**.
2. **A GitHub App,** because GitHub runs no checks on pull requests made with the built-in token. [Create one](https://github.com/settings/apps/new):
   - Any name, and the repository's address as the homepage
   - Webhook: not active
   - Repository permissions: **Contents**, **Issues** and **Pull requests**, each "Read and write", and nothing else
   - Installed only on this account

   Then generate a private key, which downloads a `.pem` file, and install the app on **this repository only**.
3. **An environment for the key,** so that only `main` can use it. Settings → Environments → New environment, named `release`. Under deployment branches and tags, choose "Selected branches and tags" and add `main`. Add an environment secret named `RELEASE_APP_PRIVATE_KEY` with everything in the `.pem` file, then delete the file.
4. **The app's client ID.** Settings → Secrets and variables → Actions → Variables → New repository variable, named `RELEASE_APP_CLIENT_ID`. This is not a secret.
5. **The title check.** Add `title` to the required checks for `main`.
6. **The website.** Settings → Pages → Source: **GitHub Actions**. Then Settings → Environments → `github-pages` → add a deployment rule for the **tag** `v*`, because a release runs from its tag. Start [Website](../.github/workflows/website.yml) by hand once.

After the first release:

7. **Make the image public.** On the repository's page, under Packages, open `smorgasbook` → Package settings → Change visibility.
8. **Let Vercel follow releases.** In the project's settings, under Environments → Production, change the branch from `main` to `release`. From then on, merging to `main` changes nothing for a family.

If the key may have leaked, delete it in the app's settings and generate a new one.
