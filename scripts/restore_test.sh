#!/usr/bin/env bash
set -euo pipefail

# Verify a pg_dump backup can be restored cleanly into a temporary database
DUMP_FILE="${1:?Usage: restore_test.sh <path-to-dump>}"
TEST_DB="bus_ops_restore_test"

psql "$DATABASE_SYNC_URL" -c "DROP DATABASE IF EXISTS $TEST_DB;"
psql "$DATABASE_SYNC_URL" -c "CREATE DATABASE $TEST_DB;"
pg_restore --no-owner --no-acl -d "${DATABASE_SYNC_URL%/*}/$TEST_DB" "$DUMP_FILE"
psql "${DATABASE_SYNC_URL%/*}/$TEST_DB" -c "SELECT count(*) FROM routes;"
psql "$DATABASE_SYNC_URL" -c "DROP DATABASE $TEST_DB;"

echo "Restore verification PASSED."
