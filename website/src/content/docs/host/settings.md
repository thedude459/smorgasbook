---
title: Settings
description: Every setting of Smorgasbook, and what it means.
---

Settings are environment variables. On Vercel, they are in the project's settings, and a change needs a new deployment. In Docker, they are in `.env` and `compose.yaml`.

| Setting | Value |
|---|---|
| `DATABASE_URL` | Where the recipes are kept: `postgres://…`, or `file:/data/cookbook.db` for a file. Vercel needs Postgres. The Docker image uses a file unless you say otherwise |
| `SITE_URL` | The site's address, used in invitation links. It must start with `https://`, except on localhost. Vercel fills it in by itself |
| `SETUP_CODE` | Creates the host's account at `/setup`, once. At least 16 random characters. Remove it afterwards |
| `BEHIND_PROXY` | `yes` if a proxy that you trust reports visitors' addresses. This is always so on Vercel |

If a setting is missing or wrong, the log names it.

`DATABASE_URL` and `SETUP_CODE` are secrets. Never put them in a public place, such as an issue on GitHub.
