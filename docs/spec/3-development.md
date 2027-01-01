# 3. Development practices

Status: **agreed**. Change it by pull request.

## The spec comes first

1. Change the spec before the code when behaviour changes, in the same pull request or an earlier one.
2. Name the requirement IDs in each pull request and in the tests that prove them.
3. Build only what a requirement asks for.

## Tech stack

| Part | Choice | Why |
|---|---|---|
| Language | TypeScript in strict mode, no `any` | Mistakes show up before anyone cooks from them |
| Runtime | The current long-term support version of Node.js | Same on Vercel and in Docker |
| App | Next.js and React | Pages and server code in one project |
| Checking data | Zod | One definition gives both the check and the type |
| SQL databases | Kysely | One set of typed queries for Postgres and SQLite, with migrations |
| Styling | Plain CSS with shared variables | Little to learn, nothing to keep up with |
| AI models | The official Anthropic and OpenAI libraries, inside their adapters | They handle retries and errors |
| Tests | Vitest, Playwright, axe | Rules, browser and accessibility |
| Code checks | ESLint, Prettier, Knip | Rules, layout and unused code |
| Packages | npm, with a lock file | Comes with Node.js |
| Releases | Release Please | Works out the version and changelog; see [decision 4](../decisions/0004-release-please.md) |

A new dependency needs a reason in its pull request: what it saves, who maintains it, and its license.

## Workflow

- `main` holds finished work that may not be released yet. Families run releases, not `main`.
- Work happens on short branches, each with a pull request. Its title follows [Conventional Commits](../../CONTRIBUTING.md#titles).
- The owner reviews and squash-merges on GitHub. Nobody else merges, except that Dependabot's low-risk updates merge by themselves once the checks pass: fixes to any npm package, and minor versions of packages used only for development.
- The repository is public, so it never holds family recipes, real scans, passwords or keys. Test files are made up for the purpose, and secret scanning is on.

## Testing

| Kind | Covers | Tool |
|---|---|---|
| Unit | Rules: parsing, handling of replies from AI models | Vitest |
| Measures | Every list entry has a source; known phrases match, vague ones do not; unsafe suggestions are blocked | Vitest |
| Access | Every role against every action, including guests, former members and links that are off | Vitest |
| Contract | Every adapter behaves the same: one shared suite per port, run against each | Vitest |
| Browser | Join, sign in, import, check, save, copy, share, open as a guest, search, print, delete | Playwright |
| Reading quality | Real family scans, compared by a person | A manual checklist |

Automated tests use real Postgres and SQLite, a real S3-compatible server ([Versity's](https://github.com/versity/versitygw)), and stand-ins for the AI services, so they are free and repeatable. Vercel Blob has no local version, so its adapter is also checked by hand on a real deployment before each release.

The browser tests run on two setups: Postgres with S3-compatible storage, and SQLite with a local folder. They use Chrome's engine, and Safari's as on an iPhone. One test finds every page by itself and opens it as a stranger, and another as someone signed in who does not belong there.

Stand-ins cannot show how well handwriting is read. Before import is released, and whenever the reader changes, import at least five of the hardest real cards with one paid and one free model, and check every quantity. `npm run read-card` does this without the app. The README lists the models tried and how they did.

## Every pull request must pass

- A title that says what kind of change it is
- Prettier, ESLint, Knip and strict type checking
- Unit, access, contract and browser tests, with at least 80% of `core/` and `adapters/` covered
- Automated accessibility checks on every page
- A build of the website, where a broken link is an error
- A production build, and a Docker image that has no known serious vulnerability with a fix and passes the browser tests
- CodeQL for security mistakes in the code, zizmor for those in the workflows, and a scan for secrets
- A check that every package is the one its maintainer published

On every pull request and every week, OWASP ZAP also attacks a throwaway copy of the app, as a stranger who is not signed in. It never touches a real site. What it finds is fixed, not ignored.

GitHub Actions runs them all, and Dependabot reports vulnerable packages and proposes updates every week. New versions wait 7 days, or 21 for major ones, so that others find bad releases first. Security fixes do not wait.

## Code

### Repository layout

One app in one package. A monorepo would add tooling with nothing to share between packages; see [decision 1](../decisions/0001-one-package.md) for when that would change.

```text
smorgasbook/
├── src/
│   ├── app/            Pages, actions and routes (Next.js)
│   ├── ui/             Buttons, forms and layout used by more than one page
│   ├── core/           The rules, grouped by subject
│   │   ├── accounts/
│   │   ├── families/
│   │   ├── recipes/
│   │   ├── sharing/
│   │   ├── access.ts   Who may do what: the one place that decides
│   │   ├── errors.ts   The kinds of expected error
│   │   └── ports/      Data store, scan store, recipe reader
│   ├── adapters/
│   │   ├── data/       sql/ (shared queries), postgres/, sqlite/, memory/
│   │   ├── scans/      vercel-blob/, s3/, folder/
│   │   └── reader/     anthropic/, openai-compatible/
│   └── config/         Reads and checks settings, then picks the adapters
├── scripts/            Commands a host runs on their own computer
├── tests/
│   ├── contract/       The shared suite for each port
│   ├── browser/        Playwright
│   └── pictures/       Takes the website's screenshots
├── docker/             Dockerfile and Compose examples
├── docs/               spec/, decisions/, hosting/
└── .github/            Checks, and issue and pull request templates
```

- Folders appear when they have something in them, not before.
- Files are grouped by subject, not by kind: no `utils/`, `helpers/` or `types/` folders that collect everything.
- A unit test sits beside the file it tests, as `recipe.test.ts`.

| Folder | May use |
|---|---|
| `core/` | Only itself, Zod, and encryption from Node.js |
| `ui/` | Itself, and types from `core/` |
| `adapters/` | `core/` |
| `config/` | `core/` and `adapters/` |
| `app/` | `core/`, `ui/` and `config/`, never an adapter directly |

Dependencies point inward, and ESLint enforces it. Pages and routes stay thin: check the input, call a rule in `core/`, show the result.

### Clean code

- Prefer the simplest code that meets the requirement. Do not build for a need nobody has yet.
- Name things with the words in the spec: *cookbook*, *recipe*, *scan*, *member*, *guest*. One word per idea, everywhere.
- One job per function and one idea per file. Rules are plain functions that do not read or write anything themselves.
- Comments say why, not what.
- Leave code you touch a little better, but keep unrelated clean-up in its own pull request.

### Avoiding duplicate code

Look for an answer in this order, and stop at the first that works:

1. Something already in this repository
2. The language, the browser, Node.js or Next.js
3. A library we already use
4. A new, well-known library, if the problem is hard to get right
5. Our own code

**Always shared, from the first use:** access rules, input checks, error kinds, settings, and anything about security. Two versions of these would drift apart and become bugs.

**Shared on the third use:** everything else. Two pieces of code that look alike today may change for different reasons, and the wrong shared code costs more than a copy.

**Use a library, do not write our own,** for: encryption and password hashing (Node.js has both), reading and writing zip files, turning PDF pages into images, opening HEIC photos, and talking to databases, storage and AI services. **Write our own** when it is a few clear lines.

A library used in several places is reached through one file of ours, so replacing it is one change.

### Handling errors

There are two kinds, handled differently:

| | Expected | Unexpected |
|---|---|---|
| **Example** | Wrong password, recipe changed by someone else, AI model busy | A bug, or a database that is down |
| **In code** | A named error from `core/errors.ts` | Anything else |
| **The person sees** | What happened and what to do next | "Something went wrong", with a short code to pass to the host |
| **The log gets** | Nothing, or one line | Full details beside the same code, without private data |

The expected kinds are: *invalid input*, *not signed in*, *not found*, *changed by someone else*, *limit reached* and *service unavailable*. Each maps to one message style and one HTTP status, in one place.

- **Not allowed looks like not found.** Otherwise the app would confirm that a private recipe exists.
- **Adapters translate.** A Postgres or Anthropic error becomes one of ours at the edge, so the rest of the app never depends on a service's own errors.
- **Every call to an outside service has a time limit.** Only the adapter retries, only for faults likely to pass, and only when repeating is harmless.
- **Never lose what someone typed.** A failed save keeps the form filled in.
- **Leave nothing half done.** Related changes succeed or fail together. A scan whose recipe was never saved is cleaned up later.
- **Never hide an error.** An empty `catch` needs a comment saying why it is safe.
- **Test the failures,** not only the successes.

### Security

Security comes before features and speed. Every pull request says who can reach what it changes, what that costs, and what limits it.

We follow the [OWASP ASVS](https://owasp.org/www-project-application-security-verification-standard/) level 1 checklist, and record how each release meets it. The design is in [Architecture](2-architecture.md#security); these are the everyday rules.

| Risk | Rule |
|---|---|
| Seeing someone else's recipes | Every request goes through `core/access.ts`. A new page or route needs an access test |
| Stolen sign-ins | Cookies are unreadable by scripts and sent only over HTTPS. Signing in creates a new session and ends the old one. Unused sessions end after 30 days. What could take over an account takes a password again. The host can add codes from an app |
| Forged requests | Any change checks that it came from our own site |
| Injected scripts | No raw HTML from recipes. A content security policy limits what a page can run |
| Injected SQL | Values are always passed as parameters, never joined into a query |
| Harmful uploads | Check size and real content, not the file name. Never trust or run a file |
| Harmful restore files | Only owners restore. Limit the size and the number of recipes, and check each one like the recipe form does. Once files are archives: limit unpacked size and file count, and refuse paths that point outside |
| Tricks inside a scan | The AI model has no tools and no access to data. Its answer is checked like any other input |
| Guessing | Limits on what people choose or could guess: passwords, the setup code and codes from an app. Sessions, invitations, resets and share links need none, because each holds 256 random bits. One that has the wrong form is refused before the database is asked |
| Bots and floods | Visitors who are not signed in do not reach the database, storage or an AI model just by opening a page. A test checks every page. Exceptions are listed there with a reason |
| Leaked secrets | Only in settings, never in code, logs, error messages or pages. The app refuses weak ones at start |
| Risky dependencies | Lock file, checked signatures, Dependabot, and GitHub Actions pinned to exact versions |
| The container | Runs without administrator rights and holds only what the app needs |

Also:

- Log security events, such as failed sign-ins, resets and removed members, without private data. Never log recipes, scans, email addresses, passwords or link secrets.
- Send nothing home: no usage tracking.
- Previews never use a family's real database.
- A change to sign-in, access, links or uploads gets a security review of its own before merging.
- Problems are reported privately, as `SECURITY.md` explains, and fixed before the details are published.

## Documentation

| What | Where | For |
|---|---|---|
| **README, changelog** | Top of the repository | Developers |
| **TSDoc comments** | On every port, and everything `core/` exports | Contributors |
| **Decision records** | `docs/decisions/`, one short page each: the situation, the choice, the consequences | Anyone asking "why?" |
| **[Website](https://thedude459.github.io/smorgasbook/)** | `website/`: features, how-to, and guides for Vercel, Docker, settings, backup and upgrades. Built with Starlight, and published with each release; see [decision 5](../decisions/0005-website.md) | Families, hosts, and anyone deciding whether to use it |
| **`CONTRIBUTING.md`, `SECURITY.md`, `CODE_OF_CONDUCT.md`** | Top of the repository | Contributors, and people reporting a security problem privately |
| **`AGENTS.md`** | Top of the repository | AI coding tools, which follow the same rules and reviews as people |

TSDoc is the TypeScript form of JSDoc. TypeScript already states the types, so a comment says what the types cannot: what the thing is for, units, what an empty result means, and which errors to expect. A comment that only repeats the name is left out. ESLint checks that they are present and well formed.

## API and OpenAPI

The web pages call the server directly, so the app needs no public API yet, and its internal routes may change at any time.

A public API comes in a later 0.x release, for uses such as a phone app or home automation. It will have an **OpenAPI** description, generated from the same Zod definitions that check each request, so the two cannot disagree. CI will fail if a change breaks the API without a note under **Breaking changes**. Keeping the rules in `core/` means the API can be added without rewriting them.

## Suggesting features

Anyone can suggest a feature by opening an issue. It is accepted when it fits the vision in the requirements and someone will build and maintain it. An accepted feature gets requirement IDs before it gets code.

## Adding a service

1. Open an issue that says who needs it.
2. Write one adapter for the port, and add it in `config/`.
3. Run the shared contract suite against it in CI.
4. Document its settings and limits.

An adapter needs someone to maintain it. If it cannot be tested automatically, as with Vercel Blob, that person also checks it by hand before each release.

## Releases

Versions follow [semantic versioning](https://semver.org). The first release is 0.1.0, and everything before 1.0.0 is beta.

| Change | Example | May break things? |
|---|---|---|
| Patch | 0.1.0 to 0.1.1 | No. Fixes only |
| Minor, during beta | 0.1.1 to 0.2.0 | Yes, listed under **Breaking changes** |
| Major, from 1.0.0 | 1.4.0 to 2.0.0 | Yes. Minor releases no longer can |

Beta means settings, ports, web addresses and screens may change. **It never means losing recipes:**

- A database upgrade runs by itself and keeps every recipe, or stops and changes nothing. Its steps live with the adapter and are safe to run twice.
- Every change is tested by upgrading a filled site from each earlier minor release, on every supported database. `tests/upgrades/` keeps one of each, made by that release.
- A download from any earlier release can always be restored in a newer one.
- Every breaking change comes with steps to follow, and the notes remind hosts to download their cookbooks first.
- Share links keep working. If that is ever impossible, the notes say so first.

Hosts upgrade one minor release at a time. Only the latest release gets fixes during beta.

Merging the pull request that Release Please keeps open makes a release; [Releasing](../releasing.md) has the steps. A release is a Git tag, a GitHub release with the notes from `CHANGELOG.md`, marked as a pre-release, and a Docker image with the same version. The `release` branch moves to the new tag, and Vercel deploys from that branch, so merging to `main` changes nothing for a family. The app shows its version and the word "beta" to the host.

## Build order

Each release has a [milestone](https://github.com/thedude459/smorgasbook/milestones), and each part of it an issue that names its requirements. The open milestone with the lowest number is the current release.

- An issue in a milestone is agreed. One without a milestone is an idea, or a problem nobody has planned yet. The owner decides which milestone an issue goes in.
- A pull request that finishes an issue says so with `Closes #12`, which closes it when the pull request is merged. One that does only a part names the issue without that word.
- After a release, the owner closes its milestone, and moves what was left out to a later one.

Phone layout, accessibility and access tests are part of every release.

A release is ready when its requirements have passing tests and it works on a real phone.
