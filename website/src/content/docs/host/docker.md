---
title: Run it in Docker
description: Run Smorgasbook on your own server, with the recipes in one file on its disk.
---

This runs Smorgasbook on your own server, with the recipes in one file on its disk. It needs no paid service.

It works on ordinary computers (amd64) and on ARM ones, such as a Raspberry Pi with a 64-bit system.

## What you need

- A computer that is always on, with [Docker](https://docs.docker.com/engine/install/)
- A domain name, such as `recipes.example.com`, that points to it
- Ports 80 and 443 open to the internet, for people to reach it and to get the certificate for HTTPS

## Start it

```bash
git clone --branch release https://github.com/thedude459/smorgasbook.git
cd smorgasbook/docker
cp .env.example .env
```

Open `.env` and fill in `DOMAIN` and `SETUP_CODE`. Make the setup code with `openssl rand -hex 16`. Then:

```bash
docker compose up -d
```

Go to `https://` your domain `/setup`, and create your account with the setup code. Then empty `SETUP_CODE` in `.env` and run `docker compose up -d` again.

If something is wrong, `docker compose logs app` names the setting to fix.

### Only try it out

On your own computer, without a domain:

```bash
docker run --rm -p 127.0.0.1:3000:3000 -e SITE_URL=http://localhost:3000 \
  -e SETUP_CODE=$(openssl rand -hex 16 | tee /dev/stderr) ghcr.io/thedude459/smorgasbook
```

It shows the setup code. Open `http://localhost:3000/setup`. Everything is deleted when you stop it.

### Without opening your home network

Smorgasbook needs HTTPS everywhere except on the computer it runs on. If you would rather not open ports at home, a private network or tunnel that provides HTTPS can take the place of the `https` part of `compose.yaml`. Set `SITE_URL` to the address it gives you. We have not tested one yet.

## Back up

**Do this before every update, and regularly.** The backup holds everyone's recipes, scans and accounts, so keep it somewhere safe that is not this computer.

In the `docker` folder:

```bash
docker compose stop app
docker run --rm -v smorgasbook_data:/data:ro -v "$PWD":/backup busybox \
  tar czf /backup/smorgasbook.tar.gz -C /data .
docker compose start app
```

To put it back, which **replaces everything that is there now**:

```bash
docker compose stop app
docker run --rm -v smorgasbook_data:/data -v "$PWD":/backup:ro busybox \
  sh -c "tar tzf /backup/smorgasbook.tar.gz >/dev/null && rm -rf /data/* && tar xzf /backup/smorgasbook.tar.gz -C /data"
docker compose start app
```

Anyone can also [download their own cookbook](/smorgasbook/how-to/download/) in the app.

## Update

Back up first. Then, in the `docker` folder:

```bash
git pull
docker compose up -d
```

This follows releases only. Read the [notes](https://github.com/thedude459/smorgasbook/releases) first: during beta, a minor release may need something from you.

The database is brought up to date when the app starts. An older version cannot always read it afterwards, so to go back, restore the backup too.

## Use Postgres instead

A file is enough for a family. If you prefer Postgres, fill in `POSTGRES_PASSWORD` in `.env` with `openssl rand -hex 24`, and add both files to every command:

```bash
docker compose -f compose.yaml -f compose.postgres.yaml up -d
```

To back it up:

```bash
docker compose -f compose.yaml -f compose.postgres.yaml exec -T postgres \
  pg_dump -U smorgasbook smorgasbook > smorgasbook.sql
```

That file does not hold the scans, which stay in the `data` volume. Make the backup [above](#back-up) too, right after it, with both files in each `docker compose` command.

Changing from one to the other does not move accounts. Download the cookbooks first, and restore them after.

For a Postgres server elsewhere, set `DATABASE_URL` for the app in `compose.yaml`. The connection must be encrypted.

## Check or build the image yourself

Every image is built and signed by [a public workflow](https://github.com/thedude459/smorgasbook/blob/main/.github/workflows/publish.yml). To check that yours is, with [GitHub's command line tool](https://cli.github.com):

```bash
gh attestation verify oci://ghcr.io/thedude459/smorgasbook:latest --repo thedude459/smorgasbook
```

To build it from the source instead, in the main folder, which needs about 2 GB of memory:

```bash
docker build -f docker/Dockerfile -t smorgasbook .
```

## How it is protected

- The app does not run as an administrator, cannot change its own files, and has no shell or package manager for an intruder to use.
- Only the `https` part is open to the network. It gets and renews the certificate.
- The recipes are not encrypted on the disk by Smorgasbook. Turn on disk encryption on the computer itself.

See also [every setting](/smorgasbook/host/settings/) and [how to invite people](/smorgasbook/host/people/).
