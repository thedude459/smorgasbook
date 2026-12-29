# Releasing

For the maintainer. [Release Please](https://github.com/googleapis/release-please) works out the version and the changelog from the titles of merged pull requests. [Decision 4](decisions/0004-release-please.md) says why.

## Make a release

1. Release Please keeps a pull request open named `chore(main): release X.Y.Z`. It appears after the first `feat` or `fix` since the last release, and updates itself. An update that Dependabot merged by itself is picked up with the next merge. If it cannot wait, such as a security fix, open [Release Please](https://github.com/thedude459/smorgasbook/actions/workflows/release-please.yml) and choose **Run workflow** on `main`.
2. Check that the release is [ready](spec/3-development.md#build-order) and that its [milestone](https://github.com/thedude459/smorgasbook/milestones) has no open issues left, and read the changelog in that pull request. To change a line, edit the merged pull request it came from, as described below. Edits to the release pull request itself are overwritten.
3. Merge it. Release Please creates the tag and a GitHub release, marked as a pre-release until 1.0.0.
4. [Publish](../.github/workflows/publish.yml) then builds, scans and signs the Docker image for amd64 and arm64, starts the published image the way a host would, and moves the `release` branch. That updates sites on Vercel that follow it. If anything fails, the branch stays where it is: fix the cause and re-run it, or release a fix. If `check` is what failed, the image is already public, so be quick.
5. Close the milestone.

[Website](../.github/workflows/website.yml) publishes the documentation at the same time. To correct a page between releases, merge the change and start that workflow by hand on `main`, unless `main` already describes something unreleased.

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
