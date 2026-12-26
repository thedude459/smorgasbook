# Contributing

Thank you for helping. Smorgasbook is in early beta and looked after by volunteers, so replies can take a while. Everyone who takes part follows the [code of conduct](CODE_OF_CONDUCT.md).

## Before you write code

- **Bugs:** open an issue saying what happened and what you expected.
- **Features:** open an issue first. A feature is agreed, and added to the [requirements](docs/spec/1-requirements.md), before anyone builds it. Pull requests for features nobody has agreed to may be closed.
- **Security problems:** report them privately, as [SECURITY.md](SECURITY.md) explains.

Small fixes, such as typos, need no issue.

## Making a change

1. Fork the repository and make a short branch.
2. Follow [how we write, test and release it](docs/spec/3-development.md). The short version, with the commands, is in [AGENTS.md](AGENTS.md).
3. Run `npm run check`.
4. Open a pull request with one purpose, and fill in the template.

### Titles

The title of a pull request becomes a line in the changelog and decides the next version number. It follows [Conventional Commits](https://www.conventionalcommits.org), and a check enforces it:

| Title | Means | Next version, during beta |
|---|---|---|
| `feat: print a recipe` | Something new | 0.1.0 to 0.2.0 |
| `fix: keep line breaks when copying` | A repair | 0.1.0 to 0.1.1 |
| `feat!: rename SITE_URL` | Breaks something for hosts. Explain what to do in a `BEGIN_COMMIT_OVERRIDE` block, as in [Releasing](docs/releasing.md#correct-a-line-in-the-changelog) | 0.1.0 to 0.2.0 |
| `docs:`, `test:`, `refactor:`, `build:`, `ci:`, `chore:` | Nothing a host would notice | None by itself |

A part of the app may follow in brackets, as in `fix(accounts): …`.

**Never include real family recipes, scans, names, passwords or keys,** not even in a screenshot. Make up test data.

## What happens next

- The checks on pull requests from outside wait until the maintainer has looked at the change. That protects everyone, and is not about you.
- Changes to `.github/`, to dependencies, or to sign-in, access, links and uploads get a closer look, and are easier to accept on their own.
- Only the maintainer merges.

## Using AI tools

You may. You are responsible for what you send: understand it, test it, and say in the pull request that you used one.

## License

By contributing, you agree that your work is under the [MIT license](LICENSE), and that you have the right to give it.
