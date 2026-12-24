# syntax=docker/dockerfile:1.7
# CreaNova Hub API (NestJS). Build from the repository root:
#   docker build -f apps/api/Dockerfile -t creanova-api .

FROM node:24-bookworm-slim AS base
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*
WORKDIR /repo

# ── all dependencies (build tools, prisma CLI) ──
FROM base AS deps
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
RUN --mount=type=cache,target=/root/.npm npm ci -w apps/api --include-workspace-root=false

# ── compile; this stage is also the one-off "migrate" image (it has the prisma CLI) ──
FROM deps AS build
COPY apps/api apps/api
RUN npx -w apps/api prisma generate && npm run build -w apps/api

# ── production dependencies only ──
FROM base AS prod-deps
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
RUN --mount=type=cache,target=/root/.npm npm ci -w apps/api --include-workspace-root=false --omit=dev

# ── runtime: no compilers, no dev packages, runs as the unprivileged "node" user ──
FROM base AS runtime
# ffmpeg/ffprobe make the cover image and read the length of every uploaded video
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg && rm -rf /var/lib/apt/lists/*
ENV NODE_ENV=production PORT=4000 STORAGE_ROOT=/data/storage
COPY --from=prod-deps /repo/node_modules ./node_modules
COPY --from=build /repo/node_modules/.prisma ./node_modules/.prisma
COPY --from=build /repo/apps/api/dist ./apps/api/dist
COPY --from=build /repo/apps/api/prisma ./apps/api/prisma
COPY apps/api/package.json ./apps/api/
RUN mkdir -p /data/storage && chown -R node:node /data
USER node
WORKDIR /repo/apps/api
EXPOSE 4000
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:4000/health').then(r=>r.json()).then(j=>process.exit(j.status==='ok'?0:1)).catch(()=>process.exit(1))"
CMD ["node", "dist/main.js"]
