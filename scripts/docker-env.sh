#!/usr/bin/env bash
# Creates .env.docker (git-ignored) with fresh random secrets the first time `make dev` runs.
# Never changes what is already in an existing file — the data in the Docker volumes needs the same keys.
set -euo pipefail
F=.env.docker
[ -f "$F" ] && exec ./scripts/setup-push.sh "$F" # older installs: adds the notification keys if they are missing
umask 077
cat > "$F" <<ENV
# Local Docker stack — generated $(date +%F). Keep this file: the database and password
# encryption keys below are needed to read the data in the Docker volumes.
SERVER_NAME=localhost
HTTP_PORT=80
HTTPS_PORT=443
POSTGRES_USER=creanova
POSTGRES_DB=creanova_hub
POSTGRES_PASSWORD=$(openssl rand -hex 24)
REDIS_PASSWORD=$(openssl rand -hex 24)
JWT_SECRET=$(openssl rand -base64 48 | tr -d '\n')
CSRF_SECRET=$(openssl rand -base64 48 | tr -d '\n')
FIELD_ENCRYPTION_KEYS=v1:$(openssl rand -base64 32)
# First sign-in (the hub asks to choose a new password right away)
SEED_ADMIN_EMAIL=admin@creanova.ma
SEED_ADMIN_PASSWORD=Admin-$(openssl rand -hex 6)
SEED_MEMBER_EMAIL=editor@creanova.ma
SEED_MEMBER_PASSWORD=Member-$(openssl rand -hex 6)
ENV
echo "  🔐  Created .env.docker with new random secrets"
./scripts/setup-push.sh "$F"
