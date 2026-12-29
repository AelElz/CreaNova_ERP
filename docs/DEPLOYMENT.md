# Deploying to the VPS

Tested target: Ubuntu 24.04, 2 vCPU / 4 GB RAM minimum (more disk if files stay local).

## 1. Install
```bash
sudo apt update && sudo apt install -y nginx ffmpeg git
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo bash - && sudo apt install -y nodejs
# Docker for Postgres + Redis (or install them natively)
curl -fsSL https://get.docker.com | sh
git clone https://github.com/AelElz/CreaNova_ERP.git /srv/creanova-hub && cd /srv/creanova-hub
docker compose up -d          # postgres:16 + redis:7 (change the password in docker-compose.yml first)
npm install
```

## 2. Configure
`apps/api/.env` (copy from `.env.example`): `NODE_ENV=production`, `DATABASE_URL`, `REDIS_URL`, a new `JWT_SECRET` (`openssl rand -base64 48`), `WEB_ORIGIN=https://hub.yourdomain.com`, storage + SMTP + Google settings.
`apps/web/.env.local`: `API_INTERNAL_URL=http://127.0.0.1:4000`, `NEXT_PUBLIC_UPLOAD_URL=/api`, and for calls `NEXT_PUBLIC_ICE_SERVERS` (see step 5).

```bash
npm run db:migrate -w apps/api -- --skip-seed   # or: npx prisma migrate deploy (in apps/api)
npm run db:seed                                   # first time only
npm run build
```

## 3. Run as services (pm2)
```bash
sudo npm i -g pm2
pm2 start "npm run start -w apps/api" --name hub-api
pm2 start "npm run start -w apps/web" --name hub-web
pm2 save && pm2 startup
```

## 4. nginx + HTTPS
```nginx
server {
  server_name hub.yourdomain.com;
  client_max_body_size 20m;              # chunks are 8 MB
  location /api/ {
    proxy_pass http://127.0.0.1:4000/;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_buffering off;                 # Server-Sent Events
    proxy_read_timeout 1h;
  }
  location /socket.io/ {
    proxy_pass http://127.0.0.1:4000/socket.io/;
    proxy_http_version 1.1;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "upgrade";
    proxy_set_header Host $host;
  }
  location / { proxy_pass http://127.0.0.1:3000; proxy_set_header Host $host; }
}
```
Then `sudo certbot --nginx -d hub.yourdomain.com`.
With everything on one domain, the web app reaches Socket.IO and SSE through the same origin; set `NEXT_PUBLIC_UPLOAD_URL=/api` so uploads, events and the socket use the nginx routes.

## 5. Calls across the internet (TURN)
Browsers behind strict NATs need a relay. Install **coturn** (open source):
```bash
sudo apt install -y coturn
# /etc/turnserver.conf: listening-port=3478, fingerprint, lt-cred-mech, user=hub:STRONGPASS, realm=yourdomain.com
sudo systemctl enable --now coturn
```
`NEXT_PUBLIC_ICE_SERVERS=[{"urls":"stun:hub.yourdomain.com:3478"},{"urls":"turn:hub.yourdomain.com:3478","username":"hub","credential":"STRONGPASS"}]`
Open UDP/TCP 3478 (and the relay port range) in the firewall. For larger calls (> 8 people) switch the mesh to an SFU such as **LiveKit** (open source).

## 6. Backups
`crontab -e` → `15 2 * * * cd /srv/creanova-hub && ./scripts/backup-db.sh >> backups/backup.log 2>&1`
Copy `backups/` off the server (e.g. to Google Drive or Cloudflare R2) regularly.

### Docker stack (home server)

`scripts/backup-docker-db.sh` saves the database every night at 02:15 (or as soon as the computer is
back on) to `~/creanova-backups/nightly`, then copies it to `/mnt/e/CreaNova/backups`. Both keep 14 days.
Uploaded files are not included.

```bash
# Install the schedule (once)
mkdir -p ~/.config/systemd/user
cp infra/backup/creanova-backup.* ~/.config/systemd/user/
systemctl --user daemon-reload && systemctl --user enable --now creanova-backup.timer
loginctl enable-linger ayoub    # your Linux user name: runs even when nobody is signed in

systemctl --user list-timers creanova-backup.timer    # next run
journalctl --user -u creanova-backup.service -n 20    # did the last one work?
./scripts/backup-docker-db.sh                         # back up now
```

Restore — this REPLACES everything in the hub's database with the backup:

```bash
DC="docker compose -f docker-compose.prod.yml --env-file .env.docker"
$DC stop api
docker exec -i creanova-hub-postgres-1 pg_restore --clean --if-exists --no-owner --single-transaction \
  -U creanova -d creanova_hub < ~/creanova-backups/nightly/creanova_hub-<date>.dump
$DC start api
```

Keep a private copy of `.env.docker` somewhere safe: without its `FIELD_ENCRYPTION_KEYS`, the passwords
in a backup can't be read and everyone needs a new one.
