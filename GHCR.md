# Publishing Petal images to GHCR

Your `docker-compose.yml` already tags both images for the GitHub Container Registry:

```yaml
server: ghcr.io/gouthamank/petal-server:latest
nginx:  ghcr.io/gouthamank/petal-nginx:latest
```

They're currently only built locally. To "leverage GHCR" you just need to **push** them. Two ways: manually from your machine, or automatically via GitHub Actions.

---

## Option A — Manual push (quickest)

### 1. Create a token

GHCR auth uses a Personal Access Token (classic) with the `write:packages` scope (this also implies `read:packages`).

GitHub → Settings → Developer settings → Personal access tokens → Tokens (classic) → Generate new token → check `write:packages`.

### 2. Log in

```bash
export CR_PAT=<your-token>
echo $CR_PAT | docker login ghcr.io -u gouthamank --password-stdin
```

### 3. Build and push

Because the images are already named `ghcr.io/...` in compose, you can build and push straight through:

```bash
docker compose build           # builds both, tagged as ghcr.io/gouthamank/petal-*
docker compose push            # pushes both to GHCR
```

> Note: your compose sets `platform: linux/amd64`. If you're on an Apple Silicon Mac, the build will emulate amd64 — slower, but correct for a typical amd64 VPS.

### 4. Make the packages public (optional)

By default GHCR packages are private. To let your VPS pull without logging in:

GitHub → your profile → Packages → `petal-server` / `petal-nginx` → Package settings → Change visibility → Public.

(If you keep them private, the VPS must `docker login ghcr.io` before pulling.)

---

## Option B — Automate with GitHub Actions

Push images automatically on every commit to `main` (or on tags). This uses the built-in `GITHUB_TOKEN` — no PAT needed.

Create `.github/workflows/publish.yml`:

```yaml
name: Publish images

on:
  push:
    branches: [main]
    tags: ['v*']

jobs:
  build-and-push:
    runs-on: ubuntu-latest
    permissions:
      contents: read
      packages: write            # lets GITHUB_TOKEN push to GHCR
    strategy:
      matrix:
        include:
          - name: petal-server
            context: ./server
          - name: petal-nginx
            context: ./client
    steps:
      - uses: actions/checkout@v4

      - uses: docker/login-action@v3
        with:
          registry: ghcr.io
          username: ${{ github.actor }}
          password: ${{ secrets.GITHUB_TOKEN }}

      - id: meta
        uses: docker/metadata-action@v5
        with:
          images: ghcr.io/gouthamank/${{ matrix.name }}
          tags: |
            type=raw,value=latest,enable={{is_default_branch}}
            type=sha
            type=ref,event=tag

      - uses: docker/build-push-action@v6
        with:
          context: ${{ matrix.context }}
          platforms: linux/amd64
          push: true
          tags: ${{ steps.meta.outputs.tags }}
          labels: ${{ steps.meta.outputs.labels }}
```

This builds `server` and `client` in parallel and tags each with `latest`, the commit SHA, and any `v*` release tag.

> One-time repo setting: Settings → Actions → General → Workflow permissions → allow "Read and write permissions" (or rely on the per-job `permissions:` block above, which is the modern approach and already included).

---

## Deploying from GHCR (instead of building on the VPS)

Once images are in GHCR, the VPS no longer needs Node, Python, or build tools — it just pulls. Drop the `build:` keys from a deploy-time compose so it pulls the published images:

```yaml
services:
  server:
    image: ghcr.io/gouthamank/petal-server:latest
    platform: linux/amd64
    env_file:
      - path: ./server/.env
        required: false
    network_mode: host
    restart: unless-stopped

  nginx:
    image: ghcr.io/gouthamank/petal-nginx:latest
    platform: linux/amd64
    network_mode: host
    volumes:
      - /etc/letsencrypt:/etc/letsencrypt:ro
    restart: unless-stopped
    depends_on:
      - server
```

Then on the VPS:

```bash
# only if the packages are private:
echo $CR_PAT | docker login ghcr.io -u gouthamank --password-stdin

docker compose pull
docker compose up -d
```

This is meaningfully faster than the current flow — the server build compiles mediasoup native bindings (~2 min), which now happens once in CI instead of on every VPS deploy.

---

## Caveat: nginx config is baked into the image

`client/Dockerfile` copies `nginx.conf` into the image at build time, and `DEPLOY.md` says to replace `yourdomain.com` in `client/nginx.conf` before building. That means the **published `petal-nginx` image contains your domain**. Options:

- Keep building `nginx` locally on the VPS (only push `petal-server`, which is the expensive one), **or**
- Parameterize the domain via an env var + `envsubst` in an nginx entrypoint so one image works for any domain, **or**
- Mount `nginx.conf` as a volume at deploy time instead of copying it in.

The server image has no such coupling — it's safe to publish as-is.
