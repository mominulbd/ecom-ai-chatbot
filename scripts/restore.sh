#!/usr/bin/env bash
# =============================================================================
# Ecom AI Chat: restore Postgres from a backup. Runs ON the VPS. DESTRUCTIVE: replaces the whole database.
#
#   restore.sh <name.dump> --yes        restore a backup from $APP_DIR/backups (fetched from R2 if missing)
#
# Steps: take a safety backup of the current DB -> stop app/horizon/reverb/scheduler (Caddy keeps serving the
# "updating" page) -> drop + recreate the DB -> pg_restore -> php artisan migrate (for backups older than
# the live code) -> start everything -> health check. List backups with: scripts/backup.sh list
# =============================================================================
set -Eeuo pipefail

LOG_TAG=restore
# shellcheck source=scripts/lib.sh
. "$(dirname "${BASH_SOURCE[0]}")/lib.sh"

usage() { sed -n '3,9p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'; exit 2; }

name="${1:-}"
[[ -n "$name" && "${2:-}" == "--yes" ]] || usage
name="$(basename "$name")"
[[ "$name" =~ ^[A-Za-z0-9._-]+\.dump$ ]] || die "expected a <db>-<stamp>.dump file name" 2
[[ -f "$ENV_FILE" && -f "$RELEASE_FILE" ]] || die "missing $ENV_FILE or $RELEASE_FILE" 2

backup_dir="$(env_get BACKUP_HOST_DIR "$ENV_FILE")"; backup_dir="${backup_dir:-$APP_DIR/backups}"
[[ "$backup_dir" = /* ]] || backup_dir="$APP_DIR/${backup_dir#./}"

compose up -d postgres backup
wait_healthy "$RELEASE_FILE" 120 postgres || die "postgres is not healthy"

if [[ ! -f "$backup_dir/$name" ]]; then
  log "$name not found locally; fetching from remote storage"
  compose exec -T backup pg-backup fetch "$name"
fi

log "safety backup of the current database first"
compose exec -T backup pg-backup run || die "safety backup failed; aborting before touching anything"

log "stopping application services"
compose stop app horizon reverb scheduler ssr

if ! compose exec -T backup pg-backup restore "$name" --yes; then
  warn "restore failed; the database may be incomplete. The safety backup is listed by: scripts/backup.sh list"
  exit 1
fi

log "applying migrations newer than the backup"
compose run --rm --no-TTY migrate

log "starting application services"
compose up -d
wait_healthy "$RELEASE_FILE" 300 app horizon reverb scheduler || die "services are not healthy after restore"
log "restore of $name complete"
