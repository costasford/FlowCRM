#!/usr/bin/env bash
# Dumps the FlowCRM database to a dated, compressed file and removes nightly
# dumps older than KEEP_DAYS. Meant for cron (see DEPLOY.md), safe to run by hand.
#
# A dump only gets its final name once it has been checked, so a file called
# flowcrm-nightly-*.sql.gz is always complete. If anything fails, the script
# exits with an error and deletes nothing old.
set -euo pipefail
cd "$(dirname "$0")/.."

BACKUP_DIR="${BACKUP_DIR:-$HOME/backups}"
KEEP_DAYS="${KEEP_DAYS:-14}"

umask 077 # the dump holds password hashes and contact details
mkdir -p "$BACKUP_DIR"
final="$BACKUP_DIR/flowcrm-nightly-$(date -u +%Y%m%dT%H%M%SZ).sql.gz"
partial="$final.partial"
trap 'rm -f "$partial"' EXIT

docker compose exec -T db pg_dump -U flowcrm flowcrm < /dev/null | gzip > "$partial"
gzip -t "$partial"
# pg_dump writes this line last, so a dump cut short does not have it.
if ! zcat "$partial" | tail -n 10 | grep "PostgreSQL database dump complete" > /dev/null; then
  echo "$(date -u +%FT%TZ) backup FAILED: the dump is incomplete" >&2
  exit 1
fi
mv "$partial" "$final"

find "$BACKUP_DIR" -maxdepth 1 -name 'flowcrm-nightly-*.sql.gz' -mtime "+$KEEP_DAYS" -delete
echo "$(date -u +%FT%TZ) backup ok: $(basename "$final") ($(stat -c %s "$final") bytes)"
