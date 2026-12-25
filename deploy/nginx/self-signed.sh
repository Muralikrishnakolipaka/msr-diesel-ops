#!/bin/sh
# nginx cannot start without a certificate, and Let's Encrypt cannot issue one until nginx is running.
# This makes a temporary one with openssl. Browsers warn about it until the real one is issued.
set -eu
dir="/etc/letsencrypt/selfsigned/$DOMAIN"
[ -f "$dir/fullchain.pem" ] && exit 0
mkdir -p "$dir"
openssl req -x509 -newkey ec -pkeyopt ec_paramgen_curve:prime256v1 -nodes -days 825 \
    -subj "/CN=$DOMAIN" -addext "subjectAltName=DNS:$DOMAIN" \
    -keyout "$dir/privkey.pem" -out "$dir/fullchain.pem"
chmod 600 "$dir/privkey.pem"
