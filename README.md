# CreaNova Hub — CreaNova & Roll Studio

Team platform for deliveries, projects and footage. Members post their work to a live feed instead of sending Drive links in the group chat. Every file lands in one predictable place. Admins see who pushed what, every day.

**Stack:** Next.js 16 (TypeScript) · NestJS 11 · PostgreSQL 16 + Prisma · Redis + BullMQ · Tailwind (shadcn-style) + TanStack Table

## Run everything with one command (Docker)

```bash
make dev
```

Builds and starts nginx, the web app, the API, PostgreSQL and Redis in Docker, then opens
https://localhost. The first run creates `.env.docker` (git-ignored) with random secrets and the first
admin's password — keep that file, the encryption keys in it are needed to read the data. The local
certificate is self-signed, so accept the browser warning once. `make logs`, `make ps`, `make smoke`
(security checks), `make down`.

What the stack enforces: TLS 1.3 only on 443/tcp (80/tcp just redirects), HttpOnly + Secure +
SameSite cookies, CSRF token on every change request (`GET /auth/csrf`), a nonce-based
Content-Security-Policy against XSS, PostgreSQL with Transparent Data Encryption (pg_tde: tables and
WAL encrypted on disk) reachable only over TLS, Redis only over TLS with a password, and password
hashes (argon2id) additionally encrypted with AES-256-GCM using a key that never sits in the database.

## Run it locally (hot reload, no Docker)

`make local` — PostgreSQL and Redis run as Homebrew services on this Mac (they start at login).

```bash
npm install            # once
npm run db:migrate     # apply database migrations
npm run db:seed        # creates the admin + demo member (first run only)
npm run dev            # API on :4000 + web on :3000
```

Open http://localhost:3000.

| Account | Login | Initial password |
|---|---|---|
| Admin | `admin` / admin@creanova.ma | `ChangeMe-Admin-2026!` |
| Member | `editor` / editor@creanova.ma | `ChangeMe-Member-2026!` |

Change both passwords in **Settings** after the first sign-in.

## Documentation

- In the app: **Help & docs** (`/help`) — user guides, shortcuts (press `?`), troubleshooting.
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — how the pieces fit together.
- [docs/API.md](docs/API.md) — REST, Socket.IO and SSE reference.
- [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) — VPS, nginx, HTTPS, TURN for calls, backups.

## What's inside

**For everyone**
- **Linear-style workspace**: Inbox, My work, Feed, Chat, Projects, Calendar, Library, Team, Help; keyboard-first (`⌘K`, `C`, `D`, `M`, `G` then a letter, `?`).
- **Chat (Discord-style)**: #channels, private channels, one chat per project, DMs and group DMs, threads, reactions, pins, @mentions, typing indicators, online presence, unread counts, photos/videos/files, voice notes, message search.
- **Voice & video calls** in any conversation (WebRTC, up to 8 people, screen sharing).
- **Tasks (Linear-style)**: ids like `PUM-12`, status / priority / assignee / due date, list and drag-and-drop board, comments, calendar.
- **Feed**: newest deliveries first, updated live (Server-Sent Events). Posts have inline video, reactions 🔥 ❤️ 👏 👀, comments, and review status.
- **New delivery**: the post appears at once while files upload in the background (see the upload tray).
- **Video review** (`/deliveries/<id>`): notes pinned to an exact moment of the video, with markers on the timeline. Click a note to jump there, and mark notes as done. You can switch versions and compare two versions side by side, played and scrubbed together.
- **Notifications 🔔**: new delivery on your project, approved / changes requested, comments, reactions, being added to a project. They arrive live with a toast.
- **⌘K search**: projects, deliveries, people, files, pages.
- **Upload tray**: resumable 8 MB chunked uploads, 2 files in parallel. A dropped connection retries and resumes; you can cancel or retry each file.
- **Projects**: Timeline / Files / Brief tabs, status, due date, team, and the Drive folder link.
- **My library**: folders for footage and documents, grid or table view, rename, and delete with a confirmation.
- **Portfolio** (`/u/<username>`): today / week / total, a 14-day chart, and a grid of delivered work.
- **Light / dark mode** (Settings, or the user menu); "match my device" is the default.
- **Installable app**: "Add to Home Screen" on iPhone/Android, or "Install" in Chrome.

**For admins**
- Dashboard with deliveries and videos per member today and a 14-day trend; member management; read-only access to anyone's files; activity log.
- New accounts and admin-reset passwords are **temporary**: the person must choose their own at first sign-in.

**Security**: argon2id password hashes (never returned by the API), httpOnly session cookie, rate-limited login, forgot-password links valid for 1 hour and usable once.

**Background jobs (BullMQ)**: thumbnails + duration (ffmpeg), Drive upload, nightly per-member stats, nightly cleanup of abandoned uploads.

## Backups

```bash
./scripts/backup-db.sh        # → backups/creanova_hub-<date>.sql.gz, keeps 14 days
```

On the VPS, schedule it with cron (see the comment at the top of the script).

## What still needs you (accounts / access)

| Item | What to do | Where |
|---|---|---|
| Google Drive storage | Shared Drive + service account JSON | `apps/api/.env` → `STORAGE_DRIVER=gdrive`, `GOOGLE_*` |
| Google sign-in | Google Cloud OAuth client | `GOOGLE_AUTH_ENABLED`, `GOOGLE_CLIENT_ID/SECRET` |
| Phone notifications | Nothing: `./scripts/setup-push.sh .env.docker` (or `apps/api/.env`) makes the keys | `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` — keep them, new keys switch everybody off. Needs HTTPS (or localhost); iPhones also need the hub on the Home Screen |
| Reset-password e-mails | Any SMTP account (Workspace, Resend, Brevo) | `SMTP_HOST`, `SMTP_USER`, `SMTP_PASSWORD`, `MAIL_FROM` — until then the link is printed in the API console |
| VPS + domain + HTTPS | Server access | see "Moving to the VPS" |
| Amoera font licence | Confirm web-embedding rights (same file as the website) | `apps/web/src/fonts` |

## Storage: Google Drive

The default is `STORAGE_DRIVER=local` (files in `apps/api/storage`). To push everything to the company Drive:

1. Google Cloud Console → create a project → enable the **Google Drive API** → create a **service account** → download its JSON key to `apps/api/secrets/google-service-account.json`.
2. In Google Drive, create a **Shared Drive** (needs Google Workspace) and add the service account's e-mail as **Content manager**. A personal "My Drive" won't work, because service accounts have no storage of their own.
3. In `apps/api/.env`, set `STORAGE_DRIVER=gdrive` and `GOOGLE_DRIVE_ROOT_FOLDER_ID=<shared drive or folder id>`.

The hub then keeps this layout automatically:

```
<Root>/Projects/<Studio> — <Project>/<Member>/   ← deliveries
<Root>/Members/<Member>/<library folders>/       ← personal footage & documents
```

If you don't have Workspace, Cloudflare R2 (S3-compatible, no egress fees) is the best alternative. The storage layer is a single driver class, so adding it is small.

## Google sign-in

Anyone with a Google account can ask to join. An admin approves them under **Signup approvals**, then they
sign in again and fill in their profile (the first name starts as the part of their e-mail before the @).
A password account with the same Gmail or Workspace e-mail is linked on the first Google sign-in, and its
password keeps working. To accept only your own Google Workspace, set `GOOGLE_ALLOWED_DOMAINS`.
Apple and GitHub show as "soon".

Settings in `apps/api/.env`: `GOOGLE_AUTH_ENABLED`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_CALLBACK_URL`, `GOOGLE_ALLOWED_DOMAINS`. The login page shows the Google button once it is enabled.

## Moving to the VPS

1. On the server: Docker, a checkout of this repo, `cp deploy.env.example .env.production` and fill it
   (`openssl rand …` for every secret), Let's Encrypt certificates in `infra/nginx/certs/`.
2. Firewall: allow only 22, 80 and 443 over TCP (e.g. `ufw default deny incoming; ufw allow 22/tcp; ufw allow 80/tcp; ufw allow 443/tcp`).
3. `docker compose -f docker-compose.prod.yml --env-file .env.production up -d --build`
4. **Back up `.env.production` and the `pg-keyring` volume somewhere else** — without them the
   encrypted database and password hashes can't be read.

CI/CD (`.github/workflows`): every push runs typecheck, unit + security tests, a dependency audit, a
secret scan, CodeQL, and builds the full container stack and runs `infra/scripts/smoke-test.sh` against
it. On `main`, `deploy.yml` pushes the images to GHCR and deploys over SSH (secrets: `DEPLOY_HOST`,
`DEPLOY_USER`, `DEPLOY_SSH_KEY`, `DEPLOY_KNOWN_HOSTS`, `DEPLOY_PATH`, `GHCR_READ_TOKEN`).
