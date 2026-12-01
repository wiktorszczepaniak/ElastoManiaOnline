#!/bin/sh
set -eu
: "${DATABASE_URL:?DATABASE_URL required}"
umask 077
mkdir -p "${BACKUP_DIR:-backups}"
file="${BACKUP_DIR:-backups}/elma-$(date -u +%Y%m%dT%H%M%SZ).dump"
pg_dump --format=custom --no-owner --no-acl --file="$file" "$DATABASE_URL"
pg_restore --list "$file" >/dev/null
printf '%s\n' "$file"
