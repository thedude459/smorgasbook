# Releasing

For the maintainer. [Release Please](https://github.com/googleapis/release-please) works out the version and the changelog from the titles of merged pull requests. [Decision 4](decisions/0004-release-please.md) says why.

## Make a release

1. Release Please keeps a pull request open named `chore(main): release X.Y.Z`. It appears after the first `feat` or `fix` since the last release, and updates itself.
2. Check that the release is [ready](spec/3-development.md#build-order), and read the changelog in that pull request. To change a line, edit the merged pull request it came from, as described below. Edits to the release pull request itself are overwritten.
3. Merge it. Release Please creates the tag and a GitHub release, marked as a pre-release until 1.0.0.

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

If the key may have leaked, delete it in the app's settings and generate a new one.
