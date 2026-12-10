#!/bin/sh
# Postgres init script (mount into /docker-entrypoint-initdb.d/ of the pgvector/pgvector:pg17 image).
# Creates the runtime login role used by api/ingest/worker (DATABASE_URL). It is NOT a superuser and does
# NOT have BYPASSRLS, so row-level security applies. Migrations + seed run as POSTGRES_USER (owner).
#
# Required env on the postgres container: POSTGRES_USER, POSTGRES_DB, APP_DB_USER, APP_DB_PASSWORD.
set -e
APP_DB_USER="${APP_DB_USER:-ecom_app}"
if [ -z "$APP_DB_PASSWORD" ]; then
  echo "APP_DB_PASSWORD is required to create the runtime role" >&2
  exit 1
fi
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" \
  -v app_user="$APP_DB_USER" -v app_password="$APP_DB_PASSWORD" <<'SQL'
SELECT format('CREATE ROLE %I LOGIN PASSWORD %L NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE', :'app_user', :'app_password')
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = :'app_user') \gexec
SELECT format('GRANT CONNECT ON DATABASE %I TO %I', current_database(), :'app_user') \gexec
SELECT format('GRANT USAGE ON SCHEMA public TO %I', :'app_user') \gexec
CREATE EXTENSION IF NOT EXISTS vector;
CREATE EXTENSION IF NOT EXISTS pg_trgm;
SQL
