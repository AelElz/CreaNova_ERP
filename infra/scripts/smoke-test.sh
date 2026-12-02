#!/usr/bin/env bash
# Checks a running stack from the outside: TLS policy, redirect, headers, health, CSRF, cookies.
#   ./infra/scripts/smoke-test.sh https://localhost:8443 http://localhost:8080
set -euo pipefail
HTTPS="${1:-https://localhost}"
HTTP="${2:-http://localhost}"
HOSTPORT="${HTTPS#https://}"
[[ "$HOSTPORT" == *:* ]] || HOSTPORT="$HOSTPORT:443"
fail() { echo "✗ $*"; exit 1; }
ok() { echo "✓ $*"; }

echo | openssl s_client -connect "$HOSTPORT" -tls1_2 >/dev/null 2>&1 && fail "TLS 1.2 is accepted" || ok "TLS 1.2 refused"
echo | openssl s_client -connect "$HOSTPORT" -tls1_3 2>/dev/null | grep -q "TLSv1.3" && ok "TLS 1.3 accepted" || fail "TLS 1.3 not working"

code=$(curl -s -o /dev/null -w '%{http_code}' "$HTTP/login")
[ "$code" = 301 ] && ok "HTTP redirects to HTTPS" || fail "HTTP answered $code instead of 301"

headers=$(curl -sk -D - -o /dev/null "$HTTPS/login")
for h in strict-transport-security content-security-policy x-frame-options x-content-type-options referrer-policy; do
  echo "$headers" | grep -qi "^$h:" && ok "header $h" || fail "missing header $h"
done
echo "$headers" | grep -qi "content-security-policy:.*'nonce-" && ok "CSP uses a nonce" || fail "CSP has no nonce"
echo "$headers" | grep -qiE "^server: nginx/[0-9]" && fail "nginx version is exposed" || ok "server version hidden"

curl -sk "$HTTPS/api/health" | grep -q '"status":"ok"' && ok "API healthy (database + redis over TLS)" || fail "API not healthy"

code=$(curl -sk -o /dev/null -w '%{http_code}' -X POST "$HTTPS/api/auth/login" -H 'Content-Type: application/json' -d '{}')
[ "$code" = 403 ] && ok "POST without CSRF token refused" || fail "POST without CSRF token answered $code"

cookie=$(curl -sk -D - -o /dev/null "$HTTPS/api/auth/csrf" | grep -i '^set-cookie:')
for f in HttpOnly Secure SameSite=Strict __Host-; do
  echo "$cookie" | grep -qi "$f" && ok "CSRF cookie has $f" || fail "CSRF cookie lacks $f"
done
echo "All smoke tests passed."
