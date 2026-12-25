#!/bin/sh
# Loads an encrypted backup into a database. docs/runbooks/backups.md
# Usage: restore.sh <backup.sql.gz.age> <private-key-file>, with MIGRATE_DATABASE_URL naming the database to overwrite.
set -eu
[ $# -eq 2 ] || { echo "Usage: restore.sh <backup file> <private key file>" >&2; exit 1; }
url=${MIGRATE_DATABASE_URL:?}
rest=${url#mysql://}
login=${rest%%@*}
address=${rest#*@}
host=${address%%[:/]*}
database=${address##*/}
work=$(mktemp)
trap 'rm -f "$work"' EXIT
# Decrypt and unpack completely before touching the database: a damaged file changes nothing.
age --decrypt --identity "$2" "$1" | gunzip > "$work"
tail -n 1 "$work" | grep -q 'Dump completed' || { echo "The backup is incomplete." >&2; exit 1; }
run() { MYSQL_PWD=${login#*:} mariadb --host="$host" --user="${login%%:*}" --default-character-set=utf8mb4 "$database" "$@"; }
# Start from an empty database: tables added since the backup would otherwise stop the next migration.
drops=$(run -N -e "SELECT CONCAT('DROP TABLE IF EXISTS \`', table_name, '\`;') FROM information_schema.tables WHERE table_schema = DATABASE()")
{ echo "SET FOREIGN_KEY_CHECKS=0;"; echo "$drops"; cat "$work"; } | run
echo "Restored into $database."
