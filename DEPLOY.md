# Deploying Petal

Petal needs a host that accepts inbound UDP, so a VPS rather than a PaaS. mediasoup listens on one fixed port per worker (`RTC_PORT` … `RTC_PORT + RTC_WORKERS - 1`, UDP and TCP), so only a handful of ports are exposed and no host networking is needed.

```
browser / desktop ──https──▶ Caddy (web image)  ──▶ /api, /socket.io ──▶ server :3000
        └──────── WebRTC media (UDP/TCP 40000-40003) ───────────────▶ server (mediasoup)
                                                                server ──▶ postgres
```

## 1. Server

Any Linux VPS with Docker. 2 vCPU / 2 GB handles small groups; each mediasoup worker uses one core.

```bash
curl -fsSL https://get.docker.com | sh
```

Open the firewall:

| port              | protocol  | for                                  |
| ----------------- | --------- | ------------------------------------ |
| 80, 443           | TCP       | Caddy (HTTP→HTTPS, TLS)              |
| 443               | UDP       | HTTP/3 (optional)                    |
| 40000-40003       | UDP + TCP | mediasoup, one per worker            |
| 3478, 49160-49200 | UDP + TCP | coturn, only with the `turn` profile |

Point a DNS `A` record (for example `petal.example.com`) at the server. Caddy requests the certificate on first start.

## 2. Configure

```bash
git clone https://github.com/gouthamank/petal.git && cd petal/infra
cp .env.example .env            # PETAL_DOMAIN, POSTGRES_PASSWORD, TURN_SECRET, PETAL_VERSION
cp .env.prod.example .env.prod  # server settings
```

In `.env.prod`:

- `BETTER_AUTH_SECRET`: 32+ random characters (`openssl rand -base64 32`).
- `BETTER_AUTH_URL`, `APP_URL`: `https://<your domain>`.
- `CORS_ORIGINS`: `https://<your domain>,app://petal` (the second entry lets the desktop app in).
- `RTC_ANNOUNCED_IP`: the server's public IP. mediasoup puts it in ICE candidates; a wrong value means calls connect but carry no media. Always set it here: left unset, the server announces its first network address, which inside Docker is the container's internal IP.
- `RTC_WORKERS`: keep it in sync with the port range published in `docker-compose.prod.yml`.
- `SMTP_URL`, `MAIL_FROM`: a real mail provider; sign-up needs email verification.
- Storage: `STORAGE_DRIVER=local` keeps uploads in a Docker volume. For S3 (or R2, B2, MinIO) set `STORAGE_DRIVER=s3` and the `S3_*` values; `S3_FORCE_PATH_STYLE=true` for most non-AWS providers.
- OAuth (optional): GitHub and Google client IDs and secrets. Callback URLs are `https://<domain>/api/auth/callback/github` and `…/google`.

## 3. Run

```bash
docker compose -f docker-compose.prod.yml pull     # images from GHCR, see GHCR.md
docker compose -f docker-compose.prod.yml up -d
docker compose -f docker-compose.prod.yml logs -f server
```

To build on the server instead of pulling, use `up -d --build`.

Check it: `https://<domain>/api/health` returns `{"ok":true}`; sign up, open the verification mail, create a server and join a voice channel from two devices.

## TURN (restrictive networks)

Most clients reach mediasoup directly over UDP, or over TCP on the same port. For networks that block both, run coturn:

```bash
# infra/.env:      TURN_SECRET=<random string>
# infra/.env.prod: TURN_URLS=turn:petal.example.com:3478?transport=udp,turn:petal.example.com:3478?transport=tcp
#                  TURN_SECRET=<same string>
docker compose -f docker-compose.prod.yml --profile turn up -d
```

The server signs short-lived credentials (coturn `use-auth-secret`) and sends them with each voice join.

## Upgrading

```bash
# infra/.env: PETAL_VERSION=0.2.0
docker compose -f docker-compose.prod.yml pull && docker compose -f docker-compose.prod.yml up -d
```

Database migrations run automatically when the server starts.

A deploy restarts the server, so every client reconnects and calls rejoin. If the release changes the client protocol (see ARCHITECTURE.md), the order matters:

1. Publish the desktop release first. Draft releases are invisible to the updater.
2. Deploy the server. It still accepts the previous protocol, and web users get the new build on their next load.
3. Raise `MIN_PROTOCOL` in a later release once most desktop installs have updated. Clients below it get the update screen.

Raising `MIN_PROTOCOL` before the desktop release is published leaves desktop users on an update screen with nothing to install. `MIN_PROTOCOL_OVERRIDE` raises the minimum without a rebuild, which is handy for checking the update screen.

## Finding errors

Everything goes to the server log. Crashes in people's apps are reported there too, as `client error` lines with the message, stack, page, app version and platform:

```bash
docker compose -f docker-compose.prod.yml logs server | grep '"client error"'
docker compose -f docker-compose.prod.yml logs server | grep '"level":60'    # server crashes (fatal)
```

A crash in the desktop app's own process (not the window) is written on that computer instead:

- macOS: `~/Library/Logs/Petal/main.log`
- Windows: `%APPDATA%\Petal\logs\main.log`
- Linux: `~/.config/Petal/logs/main.log`

## Backups

```bash
docker compose -f docker-compose.prod.yml exec postgres pg_dump -U petal petal | gzip > petal-$(date +%F).sql.gz
docker run --rm -v petal_storage:/data -v "$PWD":/out alpine tar czf /out/storage-$(date +%F).tgz -C /data .
```

## Desktop builds

The desktop app talks to the server baked in at build time (`VITE_SERVER_URL`). Set the repository variable `PETAL_SERVER_URL` to `https://<domain>`, add the signing secrets listed in `.github/workflows/release.yml`, then push a `v*` tag. Builds land in a draft GitHub release; publishing it makes the update visible to installed apps.
