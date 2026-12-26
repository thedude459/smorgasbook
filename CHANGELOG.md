# Changelog

What families and hosts will notice. Versions follow [semantic versioning](https://semver.org), and everything before 1.0.0 is beta.

## Unreleased

### Added

- Accounts: the host sets up the site with a setup code, invites people with one-time links, helps with forgotten passwords, and can remove accounts. Everyone can change their password or delete their account.
- Recipes: write and edit recipes in your own cookbook, in the family's own words. If a recipe was changed somewhere else while you were editing, nothing is overwritten.
- Settings: `DATABASE_URL`, `SITE_URL`, `SETUP_CODE` and `BEHIND_PROXY`. A wrong one is named on the page and in the log.
