# Container images (GHCR)

Two images are published to the GitHub Container Registry for `linux/amd64` and `linux/arm64`:

| image                             | contents                                                                        |
| --------------------------------- | ------------------------------------------------------------------------------- |
| `ghcr.io/gouthamank/petal-server` | Fastify + Socket.io + mediasoup, migrations included                            |
| `ghcr.io/gouthamank/petal-web`    | Caddy serving the web app and proxying `/api` and `/socket.io` to `server:3000` |

## Publishing

`.github/workflows/images.yml` builds both on every `v*` tag (or manually from the Actions tab) and pushes these tags:

- `0.2.0` and `0.2` from the version tag
- `latest` on version tags
- `sha-<commit>` always

```bash
git tag v0.2.0 && git push origin v0.2.0
```

The same tag also triggers the desktop release workflow.

The workflow logs in with the built-in `GITHUB_TOKEN`; no secrets are needed. The first time a package is published it is private. To pull without logging in, open the package on GitHub (Profile → Packages → `petal-server` → Package settings) and set visibility to public, or log in on the server as below.

## Pulling a private image

Create a classic personal access token with only `read:packages`, then on the server:

```bash
echo <token> | docker login ghcr.io -u gouthamank --password-stdin
```

## Building locally

Both Dockerfiles use the repository root as the build context:

```bash
docker build -f apps/server/Dockerfile -t petal-server .
docker build -f apps/web/Dockerfile -t petal-web .
```

To run a locally built pair with the production compose file, set `PETAL_IMAGE_PREFIX=petal` and `PETAL_VERSION=latest` in `infra/.env`, or use `docker compose -f infra/docker-compose.prod.yml up -d --build`.

The server image uses Debian trixie because mediasoup's prebuilt worker binaries need a newer glibc than bookworm has; on bookworm the install falls back to compiling the worker from source.
