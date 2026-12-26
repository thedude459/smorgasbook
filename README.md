# Smorgasbook

**The open source family cookbook.** A little of everything, from everyone at the table.

A home for a family's recipes. Everyone has their own private cookbook, families build shared ones together, and anyone can be given a recipe with just a link. Add a recipe by photographing the card or choosing a PDF, check what was read against the original, and keep both.

It is designed to run on Vercel or in Docker, with your choice of database, scan storage and AI model, including free and local ones.

**Status: before the first release (0.1.0).** So far people can be invited, sign in, and write recipes in their own and their families’ cookbooks, undo a delete, and download and restore a cookbook. It runs on Vercel and [in Docker](docs/hosting/docker.md). The app will be in beta until 1.0.0, so 0.x releases may bring breaking changes, but never lost recipes.

The spec has four parts:

1. [Requirements](docs/spec/1-requirements.md): what it does, and how we know it works
2. [Architecture](docs/spec/2-architecture.md): how it is put together
3. [Development practices](docs/spec/3-development.md): how it is built, tested and released
4. [Design](docs/spec/4-design.md): how it looks, and why

## The name

A *smörgåsbord* is a Swedish table with a bit of everything on it. This is the book of it.

## License

[MIT](LICENSE)
