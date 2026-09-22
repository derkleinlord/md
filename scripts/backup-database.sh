#!/usr/bin/env sh

set -eu

SCRIPT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
PROJECT_DIR=$(CDPATH= cd -- "$SCRIPT_DIR/.." && pwd)
cd "$PROJECT_DIR"

if [ ! -f .env ]; then
  echo "Fehler: $PROJECT_DIR/.env fehlt." >&2
  exit 1
fi

set -a
. "$PROJECT_DIR/.env"
set +a

: "${DATABASE_URL:?DATABASE_URL muss in .env gesetzt sein}"
: "${BACKUP_PASSPHRASE_FILE:?BACKUP_PASSPHRASE_FILE muss in .env gesetzt sein}"

BACKUP_DIR="$PROJECT_DIR/backups"
BACKUP_FILE="$BACKUP_DIR/witchtown-$(date -u +%Y%m%dT%H%M%SZ).sql.gz.gpg"
mkdir -p "$BACKUP_DIR"

pg_dump "$DATABASE_URL" \
  | gzip \
  | gpg --batch --yes --pinentry-mode loopback --passphrase-file "$BACKUP_PASSPHRASE_FILE" --symmetric --cipher-algo AES256 --output "$BACKUP_FILE"

find "$BACKUP_DIR" -type f -name 'witchtown-*.sql.gz.gpg' -mtime +14 -delete
echo "Verschlüsselte Sicherung erstellt: $BACKUP_FILE"
