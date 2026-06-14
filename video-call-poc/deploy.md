# Deploying Petal

## Why a VPS (not PaaS)

mediasoup forwards WebRTC media over raw UDP (ports 10000–10100). Platforms like Render, Railway, and Heroku don't expose arbitrary UDP ports, so a plain VPS is required.

---

## Server setup (Ubuntu 22.04)

```bash
# Install Node 18+ and mediasoup build deps
curl -fsSL https://deb.nodesource.com/setup_18.x | sudo -E bash -
sudo apt-get install -y nodejs python3 make g++

# Upload project
scp -r ./petal user@<server-ip>:~/petal
# or: git clone <your-repo>

# Build the client
cd ~/petal/client
npm install && npm run build

# Install server deps (compiles mediasoup native bindings — ~2 min)
cd ~/petal/server
npm install

# Configure env
cp .env.example .env
# Edit .env and set ANNOUNCED_IP to your server's public IP

# Run
node index.js
```

---

## Firewall rules

| Port | Protocol | Purpose |
|------|----------|---------|
| 80 | TCP | HTTP (redirected to HTTPS by nginx) |
| 443 | TCP | HTTPS — signaling |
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

## Keep it running with pm2

```bash
npm install -g pm2
pm2 start index.js --name petal
pm2 save && pm2 startup
```

---

## HTTPS + nginx

`getUserMedia` is blocked on plain HTTP for non-localhost origins. nginx serves the built client files and proxies Socket.io traffic to Express.

```bash
sudo apt install -y nginx certbot python3-certbot-nginx
```

Create `/etc/nginx/sites-available/petal`:

```nginx
server {
    listen 80;
    server_name yourdomain.com;
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl;
    server_name yourdomain.com;

    root /home/user/petal/client/dist;
    index index.html;

    location / {
        try_files $uri $uri/ /index.html;
    }

    location /socket.io/ {
        proxy_pass http://localhost:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
    }
}
```

```bash
sudo ln -s /etc/nginx/sites-available/petal /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx

# Issue TLS cert (certbot patches the ssl_certificate lines in automatically)
sudo certbot --nginx -d yourdomain.com
```

Point your domain's A record at the server IP before running certbot.

---

## Verify it works

1. Open `https://yourdomain.com` in two tabs on **different networks** (laptop + phone hotspot)
2. Join with different usernames
3. Video and audio should appear in both directions
4. If connections fail: check server logs for `mediasoup router created`; check browser console for ICE errors (usually means `ANNOUNCED_IP` is wrong)
