#!/usr/bin/env bash
# Connects the Docker stack to a mail account, so the hub can send e-mails.
# Default: Gmail / Google Workspace with an app password (https://myaccount.google.com/apppasswords).
# Other providers: SMTP_HOST=smtp.example.com SMTP_PORT=587 ./scripts/setup-mail.sh
# The password is typed hidden, tested first, and saved only in the git-ignored .env.docker.
set -euo pipefail
cd "$(dirname "$0")/.."
F=.env.docker
HOST="${SMTP_HOST:-smtp.gmail.com}"; PORT="${SMTP_PORT:-587}"
DC="docker compose -f docker-compose.prod.yml --env-file $F"
[ -f "$F" ] || { echo "  $F is missing - run make dev first."; exit 1; }

read -rp "  E-mail address that sends the messages: " ADDRESS
read -rsp "  App password (nothing shows while you type): " PASS; echo
PASS="${PASS//[[:space:]]/}"
[[ "$ADDRESS" =~ ^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+$ ]] || { echo "  That is not a valid e-mail address."; exit 1; }
[ -n "$PASS" ] && [[ "$PASS" != *\'* ]] || { echo "  The password is empty or contains a quote."; exit 1; }

echo "  Sending a test message to $ADDRESS..."
printf '%s\n' "$HOST" "$PORT" "$ADDRESS" "$PASS" | $DC exec -T api node -e '
const [host, port, user, pass] = require("fs").readFileSync(0, "utf8").split("\n");
require("nodemailer").createTransport({ host, port: +port, secure: +port === 465, auth: { user, pass } })
  .sendMail({ from: `CreaNova Hub <${user}>`, to: user, subject: "CreaNova Hub can send e-mails", text: "It works. New people will now get a confirmation when they sign up." })
  .then(() => console.log("  Test message sent."), (e) => { console.error("  Failed: " + e.message); process.exit(1); });' \
  || { echo "  Nothing was saved. Check the address and the app password."; exit 1; }

umask 077; TMP=$(mktemp); trap 'rm -f "$TMP"' EXIT
NEW=$(grep -vE '^(SMTP_HOST|SMTP_PORT|SMTP_USER|SMTP_PASSWORD|MAIL_FROM)=' "$F")
{ printf '%s\n' "$NEW"
  printf "SMTP_HOST='%s'\nSMTP_PORT='%s'\nSMTP_USER='%s'\nSMTP_PASSWORD='%s'\nMAIL_FROM='CreaNova Hub <%s>'\n" "$HOST" "$PORT" "$ADDRESS" "$PASS" "$ADDRESS"
} > "$TMP"
cat "$TMP" > "$F"
echo "  Saved. Restarting the part that sends e-mails..."
# Only the API reads these settings: leave the database and the certificates alone.
$DC up -d --no-build --no-deps --wait --wait-timeout 120 api >/dev/null 2>&1 \
  || { echo "  Saved, but the restart failed. See: $DC logs --tail 50 api"; exit 1; }
# Reload, not restart: visitors stay connected and the ports are never given up.
$DC exec -T nginx nginx -s reload >/dev/null 2>&1 || $DC restart nginx >/dev/null 2>&1
echo "  Done. The hub now sends its e-mails from $ADDRESS."
