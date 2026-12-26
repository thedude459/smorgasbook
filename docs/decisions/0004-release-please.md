# 4. Release Please makes the releases

Date: 2026-12-26

## Situation

A release needs a version number, a changelog, a tag and a GitHub release. The repository is for developers, and the live app is for families, so the changelog can speak the language of pull requests. The owner must decide when a release happens.

## Decision

[Release Please](https://github.com/googleapis/release-please) keeps a release pull request up to date. Merging it makes the release. Pull request titles follow [Conventional Commits](https://www.conventionalcommits.org), and a check enforces it.

We considered:

- **semantic-release:** it releases on every merge, with nobody deciding.
- **Changesets:** made for many packages in one repository. We have one.
- **A workflow of our own with a hand-written changelog:** no app or key to look after, but every pull request edits the same file, and the version is easy to get wrong.

## Consequences

- Release Please needs a GitHub App of its own, because GitHub runs no checks on pull requests made with the built-in token. Its key can write to this repository. It is kept in an environment that only `main` can use, and changes to `main` need a reviewed pull request.
- Pull requests merged before this decision have other titles. The notes for 0.1.0 are written by hand in the pull request that made it.
- The repository uses Git's SHA-256, which few do. If Release Please stops supporting it, we go back to a workflow of our own.
