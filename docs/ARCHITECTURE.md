# Architecture

```
Browser (Next.js 16, React 19)
 │  HTTP  /api/*  ──► Next.js rewrite ──► NestJS API (:4000) ──► PostgreSQL (Prisma)
 │  HTTP  chunked uploads (direct to :4000 or /api in prod)        │
 │  SSE   /events   — feed / notifications / task refresh         ├─► Redis (BullMQ queues, cache, pub/sub, presence)
 │  WS    /socket.io — chat, typing, presence, call signaling      └─► Storage: local disk  or  Google Drive (Shared Drive)
 └─ WebRTC (browser ↔ browser) — voice/video calls, media never touches the server
```

## Back end (`apps/api`, NestJS 11)

| Module | Responsibility |
|---|---|
| `auth` | Login (argon2id), httpOnly JWT cookie, change / forgot / reset password, Google placeholder |
| `users` | Members, profiles, avatars; admins create accounts with temporary passwords |
| `projects` | Projects, members, Drive folder link, project key for task ids |
| `submissions` | Deliveries (feed), versions, review, timecoded comments, reactions |
| `library` / `uploads` / `storage` | Folders, files, resumable 8 MB chunked uploads, local + Google Drive drivers, streaming with HTTP Range |
| `chat` | Channels (public / private / direct / per-project), messages, threads, reactions, pins, search, unread counts; Socket.IO gateway for live events, typing, presence and WebRTC signaling |
| `tasks` | Linear-style issues (status, priority, assignee, due date, comments), calendar feed |
| `notifications` / `events` | In-app notifications + Server-Sent Events (Redis pub/sub so it scales to several processes) |
| `jobs` | BullMQ: thumbnails & metadata (ffmpeg / sharp), Drive sync, nightly stats, upload cleanup |
| `stats` / `activity` / `search` | Admin dashboard, audit log, ⌘K search |

Real-time transports:
- **Socket.IO** (`/socket.io`) — the same open-source approach Discord-style apps use for chat. The Redis adapter shares rooms between API processes.
- **SSE** (`/events`) — simple one-way refresh signals for the feed, tasks and notifications.
- **WebRTC** mesh (≤ 8 people) — browser-to-browser media; the server only relays offers/answers/ICE.

## Front end (`apps/web`, Next.js 16)

- App Router, all app pages are client components using **TanStack Query** for server state.
- **Tailwind CSS v4** design tokens in `src/app/globals.css` (light/dark, Linear-style neutral surfaces, CreaNova teal accent, orange for create actions).
- UI primitives in `src/components/ui` (shadcn-style on Radix), tables with **TanStack Table**.
- `lib/socket.tsx` (one socket per tab), `lib/live.ts` (SSE), `lib/uploads.tsx` (background resumable uploads), `lib/shortcuts.tsx` (keyboard shortcuts).

## Data model (PostgreSQL)

Core: `User`, `Project`, `ProjectMember`, `Submission`, `Asset`, `Folder`, `Comment`, `Reaction`.
Chat: `Channel`, `ChannelMember` (lastReadAt → unread counts), `Message` (threads via `parentId`), `MessageReaction`.
Tasks: `Task`, `TaskComment`. Other: `Notification`, `Activity`, `DailyStat`, `UploadSession`, `PasswordResetToken`.
See `apps/api/prisma/schema.prisma`.

## Access rules (summary)

- Delivery and project files: everyone in the studio. Personal library: owner + admins (read-only).
- Chat files: members of the conversation (anyone for public channels).
- Direct messages: only their members — admins do not see them.
