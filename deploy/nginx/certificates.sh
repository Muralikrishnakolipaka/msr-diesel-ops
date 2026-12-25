#!/bin/sh
# Points nginx at the Let's Encrypt certificate if there is one, otherwise the self-signed one.
# Runs when the container starts, then every six hours to pick up renewals.
#   certificates.sh            choose, and keep checking
#   certificates.sh --reload   choose again now and reload nginx
set -eu

choose() {
    live="/etc/letsencrypt/live/$DOMAIN"
    [ -f "$live/fullchain.pem" ] || live="/etc/letsencrypt/selfsigned/$DOMAIN"
    mkdir -p /etc/nginx/certs
    ln -sf "$live/fullchain.pem" /etc/nginx/certs/fullchain.pem
    ln -sf "$live/privkey.pem" /etc/nginx/certs/privkey.pem
}

choose
if [ "${1:-}" = "--reload" ]; then
    nginx -s reload
else
    (while sleep 21600; do choose && nginx -s reload; done) &
fi
