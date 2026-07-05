# Deploying Petal

## Why a VPS (not PaaS)

mediasoup forwards WebRTC media over raw UDP (ports 10000–10100). Platforms like Render, Railway, and Heroku don't expose arbitrary UDP ports, so a plain VPS is required.

Both containers use `network_mode: host` so mediasoup can bind UDP ports directly without mapping 200 individual ports.

---

## Prerequisites (VPS only — no Node or Python needed)

```bash
# Docker
curl -fsSL https://get.docker.com | sh

# certbot (for TLS — no build deps, just a small package)
sudo apt install -y certbot
```

---

## Setup

### 1. Upload the project

```bash
scp -r ./petal user@<server-ip>:~/petal
# or: git clone <your-repo>
```

### 2. Set your domain

Replace `yourdomain.com` in `client/nginx.conf` (two occurrences).

### 3. Configure env

```bash
cp server/.env.example server/.env
# Edit server/.env — set ANNOUNCED_IP to your server's public IP
```

### 4. Get a TLS certificate

Port 80 must be free (Docker not yet started):

```bash
sudo certbot certonly --standalone -d yourdomain.com
```

Certs land in `/etc/letsencrypt/live/yourdomain.com/` and are mounted read-only into the nginx container.

### 5. Build and start

```bash
docker compose up -d --build
```

The server build compiles mediasoup native bindings (~2 min on first run).

### 6. Enable cert auto-renewal

```bash
sudo systemctl enable --now certbot.timer
```

The timer renews certs automatically. After renewal, restart the nginx container to pick up the new cert:

```bash
docker compose restart nginx
```

---

## Firewall rules

| Port | Protocol | Purpose |
|------|----------|---------|
| 80 | TCP | HTTP → HTTPS redirect |
| 443 | TCP | HTTPS — signaling + static files |
| 10000–10100 | UDP | mediasoup WebRTC media |
| 10000–10100 | TCP | mediasoup WebRTC media (TCP fallback) |

```bash
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw allow 10000:10100/udp
sudo ufw allow 10000:10100/tcp
```

If on AWS, set these in the EC2 security group instead of ufw.

---

## Verify it works

1. Open `https://yourdomain.com` in two tabs on **different networks** (laptop + phone hotspot)
2. Enter different usernames — you'll land on the channel sidebar
3. Both tabs click the same voice channel (e.g. **Lounge**) — each other's username should appear under the channel in the sidebar
4. Audio should be active immediately; click **Camera** in the bottom bar to enable video
5. Send a message in a text channel — it should appear in both tabs
6. If connections fail: `docker compose logs server` — check for `mediasoup router created`; check browser console for ICE errors (usually means `ANNOUNCED_IP` is wrong)
