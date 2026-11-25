#!/usr/bin/env bash
# Nightly PostgreSQL backup for CreaNova Hub.
#   ./scripts/backup-db.sh                 → writes backups/creanova_hub-YYYY-MM-DD_HHMM.sql.gz
# Keeps the last $KEEP_DAYS days (default 14). Schedule it with cron on the VPS, e.g.:
#   15 2 * * *  cd /srv/creanova-hub && ./scripts/backup-db.sh >> backups/backup.log 2>&1
set -euo pipefail
cd "$(dirname "$0")/.."

# Read DATABASE_URL from apps/api/.env unless it is already set
if [ -z "${DATABASE_URL:-}" ] && [ -f apps/api/.env ]; then
  DATABASE_URL=$(grep -E '^DATABASE_URL=' apps/api/.env | cut -d= -f2-)
fi
: "${DATABASE_URL:?DATABASE_URL is not set}"
DB_URL="${DATABASE_URL%%\?*}"   # pg_dump does not understand ?schema=public

OUT_DIR="${BACKUP_DIR:-backups}"
KEEP_DAYS="${KEEP_DAYS:-14}"
mkdir -p "$OUT_DIR"
FILE="$OUT_DIR/creanova_hub-$(date +%Y-%m-%d_%H%M).sql.gz"

PG_DUMP="$(command -v pg_dump || echo /opt/homebrew/opt/postgresql@16/bin/pg_dump)"
"$PG_DUMP" --no-owner --no-privileges "$DB_URL" | gzip -9 > "$FILE"
echo "$(date '+%F %T') backup written: $FILE ($(du -h "$FILE" | cut -f1))"

find "$OUT_DIR" -name 'creanova_hub-*.sql.gz' -mtime +"$KEEP_DAYS" -delete
# Restore: gunzip -c backups/<file>.sql.gz | psql "$DATABASE_URL"
