#!/usr/bin/env bash
# Backs up the database of the Docker stack (docker-compose.prod.yml).
#   ./scripts/backup-docker-db.sh
# Writes creanova_hub-YYYY-MM-DD_HHMM.dump to $BACKUP_DIR (this disk), then copies it to
# $BACKUP_COPY_DIR (another disk). Each folder keeps the last $KEEP_DAYS days.
# Runs every night through infra/backup/creanova-backup.timer. To restore: docs/DEPLOYMENT.md.
# Uploaded files are NOT included: only the database.
set -euo pipefail
umask 077

CONTAINER="${PG_CONTAINER:-creanova-hub-postgres-1}"
BACKUP_DIR="${BACKUP_DIR:-$HOME/creanova-backups/nightly}"
BACKUP_COPY_DIR="${BACKUP_COPY_DIR:-/mnt/e/CreaNova/backups}"
COPY_MOUNT="${COPY_MOUNT:-/mnt/e}"
KEEP_DAYS="${KEEP_DAYS:-14}"

say() { echo "$(date '+%F %T') $*"; }
fail() { say "BACKUP FAILED: $*" >&2; exit 1; }
prune() { find "$1" -maxdepth 1 -type f -name 'creanova_hub-*.dump' -mtime +"$KEEP_DAYS" -delete; }

# After a restart of the computer the database may need a moment.
for _ in $(seq 60); do
  [ "$(docker inspect -f '{{.State.Health.Status}}' "$CONTAINER" 2>/dev/null)" = healthy ] && break
  sleep 5
done
[ "$(docker inspect -f '{{.State.Health.Status}}' "$CONTAINER" 2>/dev/null)" = healthy ] || fail "the database ($CONTAINER) is not running"

mkdir -p "$BACKUP_DIR"
name="creanova_hub-$(date +%F_%H%M).dump"
tmp="$BACKUP_DIR/.$name.partial"
trap 'rm -f "$tmp"' EXIT

docker exec "$CONTAINER" sh -c 'pg_dump -Fc --no-owner --no-privileges -U "$POSTGRES_USER" -d "$POSTGRES_DB"' > "$tmp" || fail "pg_dump stopped with an error"
# Read the whole file back, so a cut or damaged backup never counts as a good one.
docker exec -i "$CONTAINER" pg_restore -f /dev/null < "$tmp" || fail "the backup file cannot be read back"
docker exec -i "$CONTAINER" pg_restore --list < "$tmp" | grep -q 'TABLE DATA public User ' || fail "the backup has no user table"
mv "$tmp" "$BACKUP_DIR/$name"
prune "$BACKUP_DIR"
say "backup written: $BACKUP_DIR/$name ($(stat -c %s "$BACKUP_DIR/$name") bytes)"

# Without this check a missing drive would silently turn into a folder on the same disk.
mountpoint -q "$COPY_MOUNT" || fail "$COPY_MOUNT is not connected: the backup exists only on this disk"
mkdir -p "$BACKUP_COPY_DIR"
cp "$BACKUP_DIR/$name" "$BACKUP_COPY_DIR/$name.partial"
cmp -s "$BACKUP_DIR/$name" "$BACKUP_COPY_DIR/$name.partial" || fail "the copy on $COPY_MOUNT is not identical"
mv "$BACKUP_COPY_DIR/$name.partial" "$BACKUP_COPY_DIR/$name"
prune "$BACKUP_COPY_DIR"
say "copied to: $BACKUP_COPY_DIR/$name"
