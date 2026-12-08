#!/bin/bash
# Run supabase/schema.sql on a scratch Postgres and check the security rules (tests/db-e2e.sql).
# Needs psql + Postgres 15+ (PGHOST/PGUSER as usual). Quick local Postgres: pip install pgserver.
set -e
cd "$(dirname "$0")/.."
DB=${DB:-sing_e2e}
psql -q -d postgres -c "drop database if exists $DB" -c "create database $DB" 2>&1 | grep -v NOTICE || true
psql -q -v ON_ERROR_STOP=1 -d $DB -f tests/supabase-stub.sql
psql -q -v ON_ERROR_STOP=1 -d $DB -f supabase/schema.sql 2>&1 | grep -v NOTICE || true
psql -q -v ON_ERROR_STOP=1 -d $DB -f supabase/schema.sql 2>&1 | grep -v NOTICE | grep -i error && echo "FAIL schema is not re-runnable" || echo "PASS schema can be run twice (safe to re-apply)"
psql -q -d $DB -f tests/db-e2e.sql 2>&1 | grep -v NOTICE | grep .
