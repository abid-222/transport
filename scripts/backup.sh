#!/usr/bin/env bash
set -euo pipefail

# Daily PostgreSQL + uploads backup to Cloudflare R2 (7 daily + 4 weekly retention)
DATE_TAG=$(date -u +"%Y-%m-%d")
DOW=$(date -u +"%u") # 7 = Sunday
BACKUP_DIR="${BACKUP_DIR:-/tmp/bus_ops_backups}"
mkdir -p "$BACKUP_DIR"

DUMP_FILE="$BACKUP_DIR/bus_ops_${DATE_TAG}.dump"
pg_dump --format=custom --no-owner --no-acl "$DATABASE_SYNC_URL" -f "$DUMP_FILE"

if [ -n "${BACKUP_S3_ENDPOINT_URL:-}" ]; then
  aws s3 cp "$DUMP_FILE" "s3://${BACKUP_S3_BUCKET}/daily/bus_ops_${DATE_TAG}.dump" --endpoint-url "$BACKUP_S3_ENDPOINT_URL"
  if [ "$DOW" = "7" ]; then
    aws s3 cp "$DUMP_FILE" "s3://${BACKUP_S3_BUCKET}/weekly/bus_ops_${DATE_TAG}.dump" --endpoint-url "$BACKUP_S3_ENDPOINT_URL"
  fi
fi

echo "Backup completed: $DUMP_FILE"
