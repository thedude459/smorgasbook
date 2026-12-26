# Changelog

What families and hosts will notice. Versions follow [semantic versioning](https://semver.org), and everything before 1.0.0 is beta.

## Unreleased

### Added

- Accounts: the host sets up the site with a setup code, invites people with one-time links, helps with forgotten passwords, and can remove accounts. Everyone can change their password, sign out their other devices, or delete their account. A device signs out by itself after 30 days without use.
- Families: anyone can start a family and invite others with one-time links. Everyone in it can read and edit the family's cookbook. Owners can remove people, share the job of owner, and delete the family.
- Recipes: write and edit recipes in the family's own words. If a recipe was changed somewhere else while you were editing, nothing is overwritten.
- Copies: put a copy of a recipe in another of your cookbooks. Later edits to one do not change the other.
- Undo a delete: a deleted recipe can be restored for 30 days.
- Download and restore: take a whole cookbook out as one file that opens in any browser, and put it back into any cookbook. Restoring only adds recipes. Files of up to 4 MB can be restored.
- A look of its own: lingonberry red on white, a coloured plate for everyone a recipe comes from, tabs for switching cookbooks, and ingredients you can tick off while cooking.
- Docker: run it on your own server with HTTPS, on a file or on Postgres.
- Settings: `DATABASE_URL`, `SITE_URL`, `SETUP_CODE` and `BEHIND_PROXY`. A wrong one is named on the page and in the log. Connections to a database over a network are always encrypted and checked.
