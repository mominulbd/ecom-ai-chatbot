#!/usr/bin/env bash
# =============================================================================
# Ecom AI Chat: Postgres backups. Runs ON the VPS; the work happens in the `backup` container, which also
# runs the nightly schedule by itself (BACKUP_CRON, default 21:30 UTC = 03:30 Asia/Dhaka).
#
#   backup.sh run            take a backup now (pg_dump -Fc, verify, sha256, upload to R2, prune)
#   backup.sh list           local + remote backups
#   backup.sh fetch <name>   download a remote backup into ./backups
#   backup.sh logs           recent backup container logs
#
# Files land in $APP_DIR/backups (BACKUP_HOST_DIR). Retention: BACKUP_RETENTION_DAYS (local, 14) and
# BACKUP_REMOTE_RETENTION_DAYS (R2, 30). Restore with scripts/restore.sh.
# =============================================================================
set -Eeuo pipefail

LOG_TAG=backup
# shellcheck source=scripts/lib.sh
. "$(dirname "${BASH_SOURCE[0]}")/lib.sh"

usage() { sed -n '3,13p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'; exit 2; }

[[ -f "$ENV_FILE" ]] || die "missing $ENV_FILE" 2
[[ -f "$RELEASE_FILE" ]] || die "missing $RELEASE_FILE (deploy first)" 2

ensure_running() {
  [[ "$(service_state "$RELEASE_FILE" backup)" =~ ^(healthy|running|starting)$ ]] || compose up -d backup
}

case "${1:-}" in
  run) ensure_running; compose exec -T backup pg-backup run ;;
  list) ensure_running; compose exec -T backup pg-backup list ;;
  fetch) [[ -n "${2:-}" ]] || usage; ensure_running; compose exec -T backup pg-backup fetch "$2" ;;
  logs) compose logs --tail=200 backup ;;
  *) usage ;;
esac
