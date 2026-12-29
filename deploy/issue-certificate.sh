#!/bin/sh
# Gets the Let's Encrypt certificate for DOMAIN. Run once on the server, after the app is up and
# the domain points at it. Running it means you accept Let's Encrypt's terms of service.
#   ./deploy/issue-certificate.sh            the real certificate
#   ./deploy/issue-certificate.sh --staging  a practice run that does not count against rate limits
set -eu
cd "$(dirname "$0")/.."

setting() { sed -n "s/^$1=//p" .env.production; }
domain=$(setting DOMAIN)
email=$(setting LETSENCRYPT_EMAIL)
[ -n "$domain" ] && [ -n "$email" ] || { echo "Set DOMAIN and LETSENCRYPT_EMAIL in .env.production." >&2; exit 1; }

if grep -q '^BEHIND_PROXY=yes$' .env.production; then
  echo "Your own web server handles HTTPS here: certbot --nginx -d $domain" >&2
  exit 1
fi

dc() { docker compose --env-file .env.production -f compose.prod.yaml "$@"; }

dc run --rm --no-deps --entrypoint certbot certbot certonly --webroot -w /var/www/certbot \
    --cert-name "$domain" -d "$domain" --email "$email" --agree-tos --no-eff-email --non-interactive "$@"

case " $* " in
    *" --staging "*)
        echo "Practice run worked. Remove it before asking for the real one:"
        echo "  docker compose --env-file .env.production -f compose.prod.yaml run --rm --no-deps --entrypoint certbot certbot delete --cert-name $domain --non-interactive"
        ;;
    *)
        dc exec nginx /docker-entrypoint.d/40-certificates.sh --reload
        echo "https://$domain now uses the Let's Encrypt certificate. It renews by itself."
        ;;
esac
