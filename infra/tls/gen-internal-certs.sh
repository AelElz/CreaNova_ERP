#!/bin/sh
# Internal TLS for the private Docker network (API ⇄ PostgreSQL, API ⇄ Redis).
# Runs once in the "certs" container; does nothing if the certificates already exist.
# Output volume layout:
#   ca.crt                      trusted by the API (NODE_EXTRA_CA_CERTS)
#   server.crt                  SANs: postgres, redis
#   postgres.key  (uid 26, 0600)  for Percona PostgreSQL (runs as uid 26)
#   redis.key     (uid 999, 0600) for Redis (runs as uid 999)
set -eu
OUT=/tls
apk add --no-cache openssl >/dev/null
if [ -s "$OUT/server.crt" ] && openssl x509 -checkend 2592000 -noout -in "$OUT/server.crt" >/dev/null; then
  echo "internal TLS certificates present and valid for 30+ days"; exit 0
fi
cd "$(mktemp -d)"
openssl req -x509 -newkey ec -pkeyopt ec_paramgen_curve:P-256 -nodes -days 3650 \
  -subj "/CN=CreaNova Hub internal CA" -keyout ca.key -out ca.crt
openssl req -newkey ec -pkeyopt ec_paramgen_curve:P-256 -nodes -subj "/CN=creanova-internal" -keyout server.key -out server.csr
printf 'subjectAltName=DNS:postgres,DNS:redis,DNS:localhost\nextendedKeyUsage=serverAuth\n' > ext.cnf
openssl x509 -req -in server.csr -CA ca.crt -CAkey ca.key -CAcreateserial -days 825 -extfile ext.cnf -out server.crt
install -m 0644 ca.crt server.crt "$OUT/"
install -o 26 -g 26 -m 0600 server.key "$OUT/postgres.key"
install -o 999 -g 999 -m 0600 server.key "$OUT/redis.key"
echo "internal TLS certificates created"
