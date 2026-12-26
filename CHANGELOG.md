# Changelog

What families and hosts will notice. Versions follow [semantic versioning](https://semver.org), and everything before 1.0.0 is beta.

## Unreleased

### Added

- Accounts: the host sets up the site with a setup code, invites people with one-time links, helps with forgotten passwords, and can remove accounts. Everyone can change their password or delete their account.
- Settings: `DATABASE_URL`, `SITE_URL`, `SETUP_CODE` and `BEHIND_PROXY`. A wrong one is named on the page and in the log. Connections to a database over a network are always encrypted and checked.
