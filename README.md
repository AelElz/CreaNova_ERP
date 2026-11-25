# CreaNova Hub — CreaNova & Roll Studio

Team platform for deliveries, projects and footage. Members post their work to a live feed instead of sending Drive links in the group chat. Every file lands in one predictable place. Admins see who pushed what, every day.

**Stack:** Next.js 16 (TypeScript) · NestJS 11 · PostgreSQL 16 + Prisma · Redis + BullMQ · Tailwind (shadcn-style) + TanStack Table

## Run it locally

PostgreSQL and Redis run as Homebrew services on this Mac (they start at login).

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

## What's inside

- **Feed**: newest deliveries first, auto-refreshes every 30 s. Posts have inline video, comments, and admin review (Approve / Changes requested).
- **New delivery**: project + type + title + files (or a link). Reusing a title on the same project creates v2, v3, …
- **Projects**: each project has a delivery timeline, members, status, due date and its Google Drive folder link.
- **My library**: personal folders for footage, photos and documents (create / rename / delete, grid or table view).
- **Portfolio** (`/u/<username>`): today / week / total counts, a 14-day chart, and a grid of the person's delivered work.
- **Admin**: dashboard (deliveries and videos per member today, 14-day trend), member management, read-only access to anyone's files, and an activity log.
- **Security**: passwords are argon2id hashes and are never returned by the API. Sessions use an httpOnly cookie. Login is rate-limited.
- **Background jobs (BullMQ)**: video thumbnails + duration (ffmpeg), Google Drive upload, and nightly per-member stats.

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

## Google sign-in (later)

Placeholders are already in `apps/api/.env`: `GOOGLE_AUTH_ENABLED`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_CALLBACK_URL`, `GOOGLE_ALLOWED_DOMAINS`. The login page shows the Google button once it is enabled.

## Moving to the VPS

`docker-compose.yml` runs Postgres + Redis. Put nginx in front: `/` → Next (3000) and `/api` → Nest (4000). Then set `NODE_ENV=production`, `WEB_ORIGIN=https://your-domain`, and `NEXT_PUBLIC_UPLOAD_URL=/api`, and raise `client_max_body_size` in nginx for big videos.
