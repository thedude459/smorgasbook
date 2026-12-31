# 5. A website on GitHub Pages, built with Starlight

Date: 2026-12-26

## Situation

The README is for developers and the app is for one family each. Families, hosts and anyone deciding whether to use Smorgasbook had nowhere to read about it. A maintainer's own family site must not serve as the public face of the project.

## Decision

A static website in `website/`, built with [Starlight](https://starlight.astro.build) and hosted on GitHub Pages. It holds the features, the how-to and the host guides. The spec, decisions and contributing guide stay in the repository, for developers.

- **Its own packages.** `website/` has its own `package.json` and lock file, so none of it reaches the app or its Docker image. This is not a monorepo: nothing is shared ([decision 1](0001-one-package.md)).
- **Published with each release,** not with each merge, so that it describes what people can install.
- **Starlight** because it turns Markdown into pages with search, dark mode and a phone layout, sends nothing to others, and is MIT-licensed. The GitHub wiki was the alternative, but its pages skip review and cannot follow releases.

## Consequences

- A change to what people see also changes the website, in the same pull request.
- `npm run pictures` takes the screenshots, with made-up recipes. Run it when a page in them changes.
- `overrides` in `website/package.json` replace vulnerable packages that Astro's SVG optimiser still asks for. Remove them when `svgo` has moved on.
