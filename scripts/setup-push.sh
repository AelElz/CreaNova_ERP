#!/usr/bin/env bash
# Gives the hub its key pair for phone notifications (Web Push), once.
# Usage: ./scripts/setup-push.sh [.env.docker]
# Keep the keys: with new ones, everybody has to turn notifications on again.
set -euo pipefail
cd "$(dirname "$0")/.."
F="${1:-.env.docker}"
[ -f "$F" ] || { echo "  $F is missing - run make dev first."; exit 1; }
grep -qE '^VAPID_PRIVATE_KEY=.' "$F" && exit 0
b64url() { openssl base64 -A | tr '+/' '-_' | tr -d '='; }
umask 077; T=$(mktemp -d "${TMPDIR:-/tmp}/push.XXXXXX"); trap 'rm -rf "$T"' EXIT
openssl ecparam -name prime256v1 -genkey -noout -outform DER -out "$T/key.der"
PRIVATE=$(dd if="$T/key.der" bs=1 skip=7 count=32 2>/dev/null | b64url)
PUBLIC=$(tail -c 65 "$T/key.der" | b64url)
[ ${#PRIVATE} = 43 ] && [ ${#PUBLIC} = 87 ] || { echo "  Could not make the keys. Nothing was saved."; exit 1; }
REST=$(grep -vE '^VAPID_(PUBLIC|PRIVATE)_KEY=' "$F")
printf '%s\n\n# Phone notifications (Web Push). Keep these: new keys switch everybody off.\nVAPID_PUBLIC_KEY=%s\nVAPID_PRIVATE_KEY=%s\n' "$REST" "$PUBLIC" "$PRIVATE" > "$T/env"
cat "$T/env" > "$F"
echo "  Notification keys added to $F"
