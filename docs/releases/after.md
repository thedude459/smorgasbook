## How to update

- **Docker:** in the `docker` folder, run `git pull`, then `docker compose up -d`. [More](https://thedude459.github.io/smorgasbook/host/docker/#update)
- **Vercel:** open the `release` branch of your fork on GitHub and press **Sync fork**. [More](https://thedude459.github.io/smorgasbook/host/vercel/#update)

To check that our workflow built the image from this repository:

```bash
gh attestation verify oci://ghcr.io/thedude459/smorgasbook:X.Y.Z --repo thedude459/smorgasbook
```

Something wrong? [Open an issue](https://github.com/thedude459/smorgasbook/issues), or report a security problem [privately](https://github.com/thedude459/smorgasbook/security/advisories/new).

## Every change
