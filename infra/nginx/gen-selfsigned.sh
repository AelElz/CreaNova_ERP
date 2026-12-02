#!/bin/sh
# Local/testing only: a self-signed certificate for nginx. On the real server use Let's Encrypt:
#   certbot certonly --webroot -w ./infra/nginx/acme -d hub.example.com
#   then copy (or symlink) fullchain.pem and privkey.pem into infra/nginx/certs/
set -eu
cd "$(dirname "$0")/certs"
NAME="${1:-localhost}"
openssl req -x509 -newkey ec -pkeyopt ec_paramgen_curve:P-256 -nodes -days 365 \
  -subj "/CN=$NAME" -addext "subjectAltName=DNS:$NAME,DNS:localhost,IP:127.0.0.1" \
  -keyout privkey.pem -out fullchain.pem
chmod 600 privkey.pem
echo "Self-signed certificate for $NAME written to infra/nginx/certs/"
