#!/usr/bin/env bash
# =============================================================================
# Ecom AI Chat — Postgres backups on the VPS (runs ON the server).
#
#   backup-postgres.sh backup              pg_dump (custom format) + roles, verify, rotate, optional R2 upload
#   backup-postgres.sh list                local backups, newest first
#   backup-postgres.sh install-cron        daily 03:30 Asia/Dhaka (21:30 UTC) via the deploy user's crontab
#   backup-postgres.sh restore <file> --yes
#                                          DESTRUCTIVE: stops the apps, recreates the database from <file>,
#                                          re-applies migrations/grants, starts the apps again
#
# Settings (read from /opt/ecom-ai-chat/.env, all optional):
#   BACKUP_DIR (default $APP_DIR/backups)   BACKUP_RETENTION_DAYS (default 14)
#   BACKUP_S3_BUCKET  BACKUP_S3_ENDPOINT  BACKUP_S3_ACCESS_KEY_ID  BACKUP_S3_SECRET_ACCESS_KEY  BACKUP_S3_PREFIX
#   When BACKUP_S3_BUCKET is set, each dump is uploaded with the official AWS CLI image (works with
#   Cloudflare R2: BACKUP_S3_ENDPOINT=https://<account_id>.r2.cloudflarestorage.com). Use a bucket lifecycle
#   rule for remote retention.
# =============================================================================
set -Eeuo pipefail
umask 077

APP_DIR="${APP_DIR:-$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)}"
COMPOSE_FILE="${COMPOSE_FILE:-$APP_DIR/docker-compose.prod.yml}"
ENV_FILE="$APP_DIR/.env"
RELEASE_FILE="$APP_DIR/.release.env"
LOCK_FILE="$APP_DIR/.backup.lock"
AWS_CLI_IMAGE="${AWS_CLI_IMAGE:-amazon/aws-cli:latest}"

log() { printf '%s [backup] %s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$*"; }
die() { printf '%s [backup] ERROR %s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$*" >&2; exit "${2:-1}"; }
usage() { sed -n '3,19p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'; exit 2; }

env_get() {
  local key="$1" file="$2" line value
  [[ -f "$file" ]] || return 0
  line="$(grep -E "^[[:space:]]*${key}=" "$file" | tail -n1 || true)"
  [[ -n "$line" ]] || return 0
  value="${line#*=}"
  if [[ "$value" =~ ^\"(.*)\"[[:space:]]*(#.*)?$ ]]; then value="${BASH_REMATCH[1]}"
  elif [[ "$value" =~ ^\'(.*)\'[[:space:]]*(#.*)?$ ]]; then value="${BASH_REMATCH[1]}"
  else value="${value%%[[:space:]]#*}"; value="${value%"${value##*[![:space:]]}"}"
  fi
  printf '%s' "$value"
}

[[ -f "$ENV_FILE" ]] || die "missing $ENV_FILE" 2
[[ -f "$RELEASE_FILE" ]] || die "missing $RELEASE_FILE (deploy first)" 2

PG_USER="$(env_get POSTGRES_USER "$ENV_FILE")"; PG_USER="${PG_USER:-postgres}"
PG_DB="$(env_get POSTGRES_DB "$ENV_FILE")"; PG_DB="${PG_DB:-ecom}"
BACKUP_DIR="$(env_get BACKUP_DIR "$ENV_FILE")"; BACKUP_DIR="${BACKUP_DIR:-$APP_DIR/backups}"
RETENTION_DAYS="$(env_get BACKUP_RETENTION_DAYS "$ENV_FILE")"; RETENTION_DAYS="${RETENTION_DAYS:-14}"
[[ "$RETENTION_DAYS" =~ ^[0-9]+$ ]] || die "BACKUP_RETENTION_DAYS must be a number" 2

compose() {
  docker compose -f "$COMPOSE_FILE" --project-directory "$APP_DIR" --env-file "$ENV_FILE" --env-file "$RELEASE_FILE" "$@"
}

upload() { # file
  local bucket endpoint prefix key_id secret
  bucket="$(env_get BACKUP_S3_BUCKET "$ENV_FILE")"
  [[ -n "$bucket" ]] || return 0
  endpoint="$(env_get BACKUP_S3_ENDPOINT "$ENV_FILE")"
  prefix="$(env_get BACKUP_S3_PREFIX "$ENV_FILE")"; prefix="${prefix:-postgres}"
  key_id="$(env_get BACKUP_S3_ACCESS_KEY_ID "$ENV_FILE")"
  secret="$(env_get BACKUP_S3_SECRET_ACCESS_KEY "$ENV_FILE")"
  [[ -n "$key_id" && -n "$secret" ]] || die "BACKUP_S3_BUCKET is set but BACKUP_S3_ACCESS_KEY_ID/SECRET are missing"
  local name; name="$(basename "$1")"
  local endpoint_args=()
  [[ -n "$endpoint" ]] && endpoint_args=(--endpoint-url "$endpoint")
  log "uploading $name to s3://$bucket/$prefix/"
  local f
  for f in "$name" "$name.sha256"; do
    # Credentials go through the environment of `docker run`, never the command line.
    AWS_ACCESS_KEY_ID="$key_id" AWS_SECRET_ACCESS_KEY="$secret" \
      docker run --rm -e AWS_ACCESS_KEY_ID -e AWS_SECRET_ACCESS_KEY -e AWS_DEFAULT_REGION=auto \
        -v "$BACKUP_DIR:/backup:ro" "$AWS_CLI_IMAGE" \
        s3 cp "/backup/$f" "s3://$bucket/$prefix/$f" --only-show-errors "${endpoint_args[@]}"
  done
}

cmd_backup() {
  exec 9>"$LOCK_FILE"
  flock -n 9 || die "another backup is running"
  mkdir -p "$BACKUP_DIR"
  chmod 700 "$BACKUP_DIR"

  local stamp file tmp
  stamp="$(date -u +%Y%m%dT%H%M%SZ)"
  file="$BACKUP_DIR/${PG_DB}-${stamp}.dump"
  tmp="$file.partial"
  trap 'rm -f "$tmp" "$BACKUP_DIR/globals-${stamp}.sql.partial"' ERR

  log "dumping database $PG_DB"
  compose exec -T postgres pg_dump -U "$PG_USER" -d "$PG_DB" --format=custom --compress=6 --no-owner --no-acl >"$tmp"
  [[ -s "$tmp" ]] || die "pg_dump produced an empty file"

  log "verifying archive"
  compose exec -T postgres pg_restore --list <"$tmp" >/dev/null || die "pg_restore could not read the archive"
  mv -f "$tmp" "$file"

  # Roles (runtime role, owner) without passwords; needed only when restoring onto a fresh cluster.
  compose exec -T postgres pg_dumpall -U "$PG_USER" --globals-only --no-role-passwords \
    >"$BACKUP_DIR/globals-${stamp}.sql.partial"
  mv -f "$BACKUP_DIR/globals-${stamp}.sql.partial" "$BACKUP_DIR/globals-${stamp}.sql"

  (cd "$BACKUP_DIR" && sha256sum "$(basename "$file")" >"$(basename "$file").sha256")
  log "backup written: $file ($(du -h "$file" | cut -f1))"

  upload "$file"

  log "removing local backups older than $RETENTION_DAYS days"
  find "$BACKUP_DIR" -maxdepth 1 -type f \( -name "${PG_DB}-*.dump" -o -name "${PG_DB}-*.dump.sha256" -o -name 'globals-*.sql' \) \
    -mtime "+$RETENTION_DAYS" -print -delete | sed 's/^/  deleted /' || true
  log "done"
}

cmd_list() {
  mkdir -p "$BACKUP_DIR"
  find "$BACKUP_DIR" -maxdepth 1 -type f -name "${PG_DB}-*.dump" -printf '%TY-%Tm-%Td %TH:%TM  %10s  %p\n' | sort -r
}

cmd_install_cron() {
  local self line
  self="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/$(basename "${BASH_SOURCE[0]}")"
  line="30 21 * * * $self backup >>$APP_DIR/backup.log 2>&1 # ecom-ai-chat-backup"
  ( crontab -l 2>/dev/null | grep -v '# ecom-ai-chat-backup' || true; echo "$line" ) | crontab -
  log "installed cron: $line"
}

cmd_restore() {
  local file="${1:-}" confirm="${2:-}"
  [[ -n "$file" && -f "$file" ]] || die "usage: restore <file.dump> --yes" 2
  [[ "$confirm" == "--yes" ]] || die "restore is destructive; re-run with --yes" 2
  if [[ -f "$file.sha256" ]]; then
    (cd "$(dirname "$file")" && sha256sum -c "$(basename "$file").sha256") || die "checksum mismatch"
  fi
  log "stopping application services"
  compose stop caddy web api ingest worker-core worker-ai
  log "recreating database $PG_DB"
  compose exec -T postgres psql -v ON_ERROR_STOP=1 -U "$PG_USER" -d postgres \
    -c "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '$PG_DB' AND pid <> pg_backend_pid();" \
    -c "DROP DATABASE IF EXISTS \"$PG_DB\";" \
    -c "CREATE DATABASE \"$PG_DB\";"
  log "restoring $file"
  compose exec -T postgres pg_restore -U "$PG_USER" -d "$PG_DB" --no-owner --no-acl --exit-on-error <"$file"
  log "re-applying migrations and runtime grants"
  compose run --rm --no-TTY migrate
  log "starting application services"
  compose up -d
  log "restore complete; check: scripts/deploy.sh status"
}

case "${1:-}" in
  backup) cmd_backup ;;
  list) cmd_list ;;
  install-cron) cmd_install_cron ;;
  restore) shift; cmd_restore "$@" ;;
  *) usage ;;
esac
