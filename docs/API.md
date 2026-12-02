# API reference (NestJS, port 4000)

All routes need the session cookie (`cnh_session`) unless marked *public*. In the browser everything goes through `/api/*`.

## Auth
| Method | Path | Notes |
|---|---|---|
| POST | `/auth/login` *public* | `{ identifier, password }` → sets cookie |
| POST | `/auth/logout` *public* | |
| GET | `/auth/me` | current user (`mustChangePassword` flag) |
| POST | `/auth/change-password` | `{ current, next }` |
| POST | `/auth/forgot` *public* | `{ email }` — e-mails a 1-hour link |
| POST | `/auth/reset` *public* | `{ token, password }` |
| GET | `/auth/providers` *public* | is Google sign-in enabled |

## People & projects
`GET /users`, `GET /users/by-username/:u`, `PATCH /users/me`, `POST /users/me/avatar`, admin: `POST /users`, `PATCH /users/:id`, `POST /users/:id/reset-password`.
`GET /projects`, `GET /projects/:slug`, `GET /projects/:id/assets`, `POST /projects`, `PATCH /projects/:id`.

## Deliveries & review
`GET /submissions?cursor&projectId&authorId&type&review`, `GET /submissions/:id`, `GET /submissions/:id/versions`, `POST /submissions` (JSON with `fileCount`, then `/uploads`), `PATCH /submissions/:id/review` (admin), `DELETE /submissions/:id`,
`GET|POST /submissions/:id/comments` (`{ body, assetId?, timecodeSec? }`), `PATCH|DELETE /submissions/:id/comments/:cid`, `POST /submissions/:id/reactions`.

When posting from an open task, include `taskId` and, when replacing its linked delivery, `previousDeliveryId`. The project must match. The task creator, assignee, or an admin can post. The API links the new delivery and moves the task to `IN_REVIEW` atomically. A stale link or ineligible task returns HTTP 409. Delivery detail includes `linkedTasks` for navigation back to the current task. Review changes accept an optional `note` (up to 2,000 characters). Task completion is a separate decision.

## Files
`POST /uploads` `{ name, size, mimeType, folderId?, submissionId?, origin? }` → `{ id, chunkSize }` ·
`PUT /uploads/:id?offset=N` (octet-stream chunk) · `GET /uploads/:id` (resume) · `DELETE /uploads/:id`.
`GET /library?folderId&ownerId&q`, `POST /library/folders`, `PATCH|DELETE /library/folders/:id`, `PATCH|DELETE /library/assets/:id`.
`GET /assets/:id/content` (Range), `/download`, `/thumbnail`, `/assets/avatar/:userId`.

## Chat
| Method | Path |
|---|---|
| GET | `/chat/channels` — my conversations + unread + browseable channels + online ids |
| POST | `/chat/channels` `{ name, topic?, type: PUBLIC\|PRIVATE, memberIds? }` |
| POST | `/chat/direct` `{ userIds }` — find-or-create DM / group DM |
| GET/PATCH | `/chat/channels/:id` |
| POST | `/chat/channels/:id/join` · `/leave` · `/members` · `/read` |
| PATCH | `/chat/channels/:id/prefs` `{ muted?, starred? }` |
| GET/POST | `/chat/channels/:id/messages?before=` · `{ body, parentId?, attachmentIds?, meta? }` |
| GET | `/chat/channels/:id/pins` · `/files` · `/chat/messages/:id/thread` · `/chat/search?q` · `/chat/unread` |
| PATCH/DELETE | `/chat/messages/:id` |
| POST | `/chat/messages/:id/reactions` `{ emoji }` · `/chat/messages/:id/pin` |

Socket.IO (`path: /socket.io`, cookie auth). Server → client: `message:new`, `message:updated`, `typing`, `presence`, `channels:changed`, `channel:updated`, `read`, `call:participants`, `call:signal`, `call:left`.
Client → server: `typing {channelId, threadId?}`, `call:join {channelId, video}` (ack `{ok, peers}`), `call:signal {to, channelId, data}`, `call:state`, `call:leave`.

## Tasks & calendar
`GET /tasks?assignee=me|none|<id>&projectId&status&q&open=1`, `GET /tasks/:id`, `POST /tasks`, `PATCH /tasks/:id`, `DELETE /tasks/:id`, `POST /tasks/:id/comments`, `GET /calendar?from&to&mine=1`.

## Other
`GET /notifications`, `GET /notifications/unread-count`, `POST /notifications/read-all`, `POST /notifications/:id/read` · `GET /events` (SSE) · `GET /search?q` · admin `GET /stats/overview`, `/stats/activity`, `/stats/daily`, `POST /stats/refresh` · `GET /stats/member/:userId` · `GET /health` *public*.
