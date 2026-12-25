#!/bin/sh
# Makes the backup key on this computer and puts its public half in .env. docs/runbooks/backups.md
set -eu
cd "$(dirname "$0")/.."
env_file=${ENV_FILE:-.env}
key_file=${KEY_FILE:-$HOME/msr-backup-key.txt}

[ -f "$env_file" ] || { echo "Run ./scripts/dev.sh first." >&2; exit 1; }
grep -q '^BACKUP_PUBLIC_KEY=age1' "$env_file" && { echo "$env_file already has a backup key. Nothing changed."; exit 0; }
[ -e "$key_file" ] && { echo "$key_file already exists. Move it away, or copy its public key into $env_file." >&2; exit 1; }

umask 077
docker compose run --rm --no-deps -T web age-keygen 2>/dev/null > "$key_file"
public=$(sed -n 's/^# public key: //p' "$key_file")
[ -n "$public" ] || { rm -f "$key_file"; echo "No key was made. Is Docker running?" >&2; exit 1; }

rest=$(grep -v '^BACKUP_PUBLIC_KEY=' "$env_file")
printf '%s\nBACKUP_PUBLIC_KEY=%s\n' "$rest" "$public" > "$env_file"
# The running app reads .env only when its containers are made again.
[ "$env_file" != .env ] || docker compose up --detach --wait web worker

echo "Private key saved in $key_file. Keep a second copy somewhere safe: without it no backup can be read."
