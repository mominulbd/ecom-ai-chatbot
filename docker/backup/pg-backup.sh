#!/bin/sh
# Postgres backup tool (runs inside the `backup` container; PG* env points at the postgres service).
#
#   pg-backup run                 pg_dump -Fc -> verify -> sha256 -> upload to S3/R2 -> prune local + remote
#   pg-backup list                local and remote backups
#   pg-backup fetch <name>        download a remote backup into $BACKUP_DIR
#   pg-backup restore <name> --yes
#                                 DESTRUCTIVE: drop + recreate $PGDATABASE from $BACKUP_DIR/<name>
#                                 (the app containers must be stopped first; scripts/restore.sh does that)
#
# Env: PGHOST PGPORT PGUSER PGPASSWORD PGDATABASE, BACKUP_DIR (/backups), BACKUP_RETENTION_DAYS (14),
#      BACKUP_S3_BUCKET, BACKUP_S3_ENDPOINT (R2: https://<account>.r2.cloudflarestorage.com), BACKUP_S3_PREFIX
#      (postgres), BACKUP_S3_ACCESS_KEY_ID, BACKUP_S3_SECRET_ACCESS_KEY, BACKUP_REMOTE_RETENTION_DAYS (30).
set -eu
umask 077

BACKUP_DIR="${BACKUP_DIR:-/backups}"
DB="${PGDATABASE:?PGDATABASE is required}"
RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-14}"
REMOTE_RETENTION_DAYS="${BACKUP_REMOTE_RETENTION_DAYS:-30}"
PREFIX="${BACKUP_S3_PREFIX:-postgres}"

log() { printf '%s [backup] %s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$*"; }
die() { printf '%s [backup] ERROR %s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$*" >&2; exit 1; }

remote_enabled() { [ -n "${BACKUP_S3_BUCKET:-}" ]; }

aws_s3() {
  AWS_ACCESS_KEY_ID="${BACKUP_S3_ACCESS_KEY_ID:?BACKUP_S3_ACCESS_KEY_ID is required}" \
  AWS_SECRET_ACCESS_KEY="${BACKUP_S3_SECRET_ACCESS_KEY:?BACKUP_S3_SECRET_ACCESS_KEY is required}" \
  AWS_DEFAULT_REGION="${BACKUP_S3_REGION:-auto}" \
    aws ${BACKUP_S3_ENDPOINT:+--endpoint-url "$BACKUP_S3_ENDPOINT"} s3 "$@"
}

cmd_run() {
  mkdir -p "$BACKUP_DIR"
  stamp="$(date -u +%Y%m%dT%H%M%SZ)"
  name="${DB}-${stamp}.dump"
  tmp="$BACKUP_DIR/.${name}.partial"
  trap 'rm -f "$tmp"' EXIT

  log "dumping $DB"
  pg_dump --format=custom --compress=6 --no-owner --no-acl --file="$tmp" "$DB"
  [ -s "$tmp" ] || die "pg_dump produced an empty file"
  pg_restore --list "$tmp" >/dev/null || die "pg_restore cannot read the archive"
  mv -f "$tmp" "$BACKUP_DIR/$name"
  (cd "$BACKUP_DIR" && sha256sum "$name" >"$name.sha256")
  log "wrote $BACKUP_DIR/$name ($(du -h "$BACKUP_DIR/$name" | cut -f1))"

  if remote_enabled; then
    for f in "$name" "$name.sha256"; do
      aws_s3 cp "$BACKUP_DIR/$f" "s3://$BACKUP_S3_BUCKET/$PREFIX/$f" --only-show-errors
    done
    log "uploaded to s3://$BACKUP_S3_BUCKET/$PREFIX/$name"
    prune_remote
  else
    log "BACKUP_S3_BUCKET not set: local copy only (set it for off-site backups)"
  fi

  find "$BACKUP_DIR" -maxdepth 1 -type f \( -name "${DB}-*.dump" -o -name "${DB}-*.dump.sha256" \) \
    -mtime "+$RETENTION_DAYS" -print -delete | sed 's/^/  pruned local /' || true
  log "done"
}

prune_remote() {
  cutoff="$(date -u -d "@$(( $(date +%s) - REMOTE_RETENTION_DAYS * 86400 ))" +%Y%m%d%H%M%S)"
  aws_s3 ls "s3://$BACKUP_S3_BUCKET/$PREFIX/" | awk '{print $4}' | while read -r f; do
    # File names carry their UTC stamp: <db>-YYYYmmddTHHMMSSZ.dump[.sha256]
    s="$(printf '%s' "$f" | sed -n 's/.*-\([0-9]\{8\}\)T\([0-9]\{6\}\)Z\.dump.*/\1\2/p')"
    if [ -n "$s" ] && [ "$s" -lt "$cutoff" ]; then
      aws_s3 rm "s3://$BACKUP_S3_BUCKET/$PREFIX/$f" --only-show-errors && log "pruned remote $f"
    fi
  done
}

cmd_list() {
  echo "local ($BACKUP_DIR):"
  # shellcheck disable=SC2012 # our own file names (no spaces); ls -t gives newest first
  ls -1t "$BACKUP_DIR"/*.dump 2>/dev/null | while read -r f; do printf '  %s  %s\n' "$(du -h "$f" | cut -f1)" "$(basename "$f")"; done
  if remote_enabled; then
    echo "remote (s3://$BACKUP_S3_BUCKET/$PREFIX/):"
    aws_s3 ls "s3://$BACKUP_S3_BUCKET/$PREFIX/" | grep '\.dump$' | sort -r | sed 's/^/  /'
  fi
}

cmd_fetch() {
  name="${1:?usage: pg-backup fetch <name.dump>}"
  remote_enabled || die "BACKUP_S3_BUCKET is not set"
  for f in "$name" "$name.sha256"; do
    aws_s3 cp "s3://$BACKUP_S3_BUCKET/$PREFIX/$f" "$BACKUP_DIR/$f" --only-show-errors
  done
  log "fetched $BACKUP_DIR/$name"
}

cmd_restore() {
  name="${1:-}"; confirm="${2:-}"
  [ -n "$name" ] || die "usage: pg-backup restore <name.dump> --yes"
  [ "$confirm" = "--yes" ] || die "restore is destructive; re-run with --yes"
  file="$BACKUP_DIR/$(basename "$name")"
  [ -f "$file" ] || die "$file not found (pg-backup fetch <name> first)"
  if [ -f "$file.sha256" ]; then (cd "$BACKUP_DIR" && sha256sum -c "$(basename "$file").sha256") || die "checksum mismatch"; fi
  pg_restore --list "$file" >/dev/null || die "not a valid pg_dump archive"

  log "recreating database $DB"
  psql -v ON_ERROR_STOP=1 -d postgres \
    -c "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '$DB' AND pid <> pg_backend_pid();" \
    -c "DROP DATABASE IF EXISTS \"$DB\";" \
    -c "CREATE DATABASE \"$DB\";"
  psql -v ON_ERROR_STOP=1 -d "$DB" -c 'CREATE EXTENSION IF NOT EXISTS vector; CREATE EXTENSION IF NOT EXISTS pg_trgm;'
  log "restoring $file"
  pg_restore --no-owner --no-acl --exit-on-error --dbname="$DB" "$file"
  log "restore complete"
}

case "${1:-}" in
  run) cmd_run ;;
  list) cmd_list ;;
  fetch) shift; cmd_fetch "$@" ;;
  restore) shift; cmd_restore "$@" ;;
  *) sed -n '2,14p' "$0" | sed 's/^# \{0,1\}//'; exit 2 ;;
esac
