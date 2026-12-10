#!/usr/bin/env bash
# =============================================================================
# Ecom AI Chat — VPS release manager (runs ON the server, from /opt/ecom-ai-chat/scripts/deploy.sh).
#
#   deploy.sh deploy --tag <sha> [--prefix ghcr.io/<owner>/<repo>]   pull, migrate, roll out, verify, auto-rollback
#   deploy.sh rollback [--tag <sha>]                                  back to the previous (or given) release
#   deploy.sh status                                                  current release + container health
#   deploy.sh migrate                                                 run DB migrations for the current release
#   deploy.sh seed                                                    upsert super-admin, flags, prices, tutorials
#   deploy.sh logs [service...]                                       follow logs (default: all)
#   deploy.sh prune                                                   remove app images except current + previous
#
# State files in $APP_DIR:
#   .env                  secrets/config (from the PROD_ENV_FILE GitHub secret)
#   .release.env          IMAGE_PREFIX + IMAGE_TAG of the live release
#   .release.env.prev     the release before it (rollback target)
#   releases.log          append-only history (UTC time, action, tag, result)
#
# Idempotent: re-running a deploy of the live tag only re-verifies it. Concurrent runs are serialized
# with flock. Exit codes: 0 ok, 1 failed (rolled back when possible), 2 usage/preflight error.
# =============================================================================
set -Eeuo pipefail

APP_DIR="${APP_DIR:-$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)}"
COMPOSE_FILE="${COMPOSE_FILE:-$APP_DIR/docker-compose.prod.yml}"
ENV_FILE="$APP_DIR/.env"
RELEASE_FILE="$APP_DIR/.release.env"
PREV_RELEASE_FILE="$APP_DIR/.release.env.prev"
CANDIDATE_FILE="$APP_DIR/.release.env.next"
HISTORY_FILE="$APP_DIR/releases.log"
LOCK_FILE="$APP_DIR/.deploy.lock"
HEALTH_TIMEOUT="${HEALTH_TIMEOUT:-300}"
APP_SERVICES=(web api ingest worker-core worker-ai)
INFRA_SERVICES=(postgres redis centrifugo caddy)

log() { printf '%s [deploy] %s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$*"; }
warn() { printf '%s [deploy] WARN %s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$*" >&2; }
die() { printf '%s [deploy] ERROR %s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$*" >&2; exit "${2:-1}"; }

usage() { sed -n '3,20p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'; exit 2; }

# Reads KEY from a dotenv file without sourcing it (values may contain spaces, quotes or $).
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

# docker compose bound to a given release file (defaults to the live one).
compose_with() {
  local release="$1"; shift
  docker compose -f "$COMPOSE_FILE" --project-directory "$APP_DIR" \
    --env-file "$ENV_FILE" --env-file "$release" "$@"
}
compose() { compose_with "$RELEASE_FILE" "$@"; }

write_release() { # file prefix tag
  local tmp; tmp="$(mktemp "$APP_DIR/.release.XXXXXX")"
  printf 'IMAGE_PREFIX=%s\nIMAGE_TAG=%s\n' "$2" "$3" >"$tmp"
  chmod 600 "$tmp"
  mv -f "$tmp" "$1"
}

record() { printf '%s\t%s\t%s\t%s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$1" "$2" "$3" >>"$HISTORY_FILE"; }

preflight() {
  command -v docker >/dev/null || die "docker is not installed" 2
  docker compose version >/dev/null 2>&1 || die "docker compose plugin is not installed" 2
  [[ -f "$COMPOSE_FILE" ]] || die "missing $COMPOSE_FILE" 2
  [[ -f "$ENV_FILE" ]] || die "missing $ENV_FILE (written from the PROD_ENV_FILE secret)" 2
  [[ -f "$APP_DIR/Caddyfile" ]] || die "missing $APP_DIR/Caddyfile" 2
  [[ -f "$APP_DIR/centrifugo/config.json" ]] || die "missing $APP_DIR/centrifugo/config.json" 2
  if [[ ! -f "$APP_DIR/postgres/initdb/10-create-app-role.sh" ]]; then
    warn "postgres/initdb/10-create-app-role.sh missing: a fresh database would have no runtime role"
  fi
  local k
  for k in DOMAIN ACME_EMAIL POSTGRES_PASSWORD APP_DB_PASSWORD REDIS_PASSWORD APP_ENCRYPTION_KEY BETTER_AUTH_SECRET \
    CENTRIFUGO_API_KEY CENTRIFUGO_TOKEN_HMAC_SECRET; do
    [[ -n "$(env_get "$k" "$ENV_FILE")" ]] || die "$k is empty in $ENV_FILE" 2
  done
  chmod 600 "$ENV_FILE" || true
}

with_lock() {
  exec 9>"$LOCK_FILE"
  if ! flock -n 9; then
    log "another deploy is running; waiting for the lock"
    flock 9
  fi
}

retry() { # attempts delay cmd...
  local attempts="$1" delay="$2" n=1; shift 2
  until "$@"; do
    (( n >= attempts )) && return 1
    warn "attempt $n/$attempts failed: $*; retrying in ${delay}s"
    sleep "$delay"; n=$((n + 1))
  done
}

# Prints "<service> <state>" where state is healthy|starting|unhealthy|running|exited|restarting|missing.
service_state() {
  local release="$1" svc="$2" id state
  id="$(compose_with "$release" ps -q "$svc" 2>/dev/null | head -n1)"
  if [[ -z "$id" ]]; then echo "missing"; return; fi
  state="$(docker inspect -f '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' "$id" 2>/dev/null || echo missing)"
  if [[ "$(docker inspect -f '{{.State.Restarting}}' "$id" 2>/dev/null)" == "true" ]]; then state="restarting"; fi
  echo "$state"
}

wait_healthy() { # release timeout services...
  local release="$1" timeout="$2"; shift 2
  local deadline=$(( $(date +%s) + timeout )) svc state pending
  while :; do
    pending=()
    for svc in "$@"; do
      state="$(service_state "$release" "$svc")"
      case "$state" in
        healthy|running) ;;
        unhealthy|exited|dead)
          warn "$svc is $state"
          compose_with "$release" logs --no-color --tail=60 "$svc" >&2 || true
          return 1 ;;
        *) pending+=("$svc:$state") ;;
      esac
    done
    (( ${#pending[@]} == 0 )) && return 0
    if (( $(date +%s) >= deadline )); then
      warn "timed out after ${timeout}s waiting for: ${pending[*]}"
      for svc in "${pending[@]}"; do compose_with "$release" logs --no-color --tail=60 "${svc%%:*}" >&2 || true; done
      return 1
    fi
    sleep 5
  done
}

# End-to-end check through Caddy on the loopback (-k: verifies routing even before the certificate exists).
smoke_test() {
  local domain; domain="$(env_get DOMAIN "$ENV_FILE")"
  local path ok
  for path in /api/v1/health /api/health; do
    ok=0
    for _ in $(seq 1 12); do
      if curl -fsS -k --max-time 10 --resolve "${domain}:443:127.0.0.1" "https://${domain}${path}" >/dev/null 2>&1; then
        ok=1; break
      fi
      sleep 5
    done
    if (( ok == 0 )); then warn "smoke test failed: https://${domain}${path}"; return 1; fi
    log "smoke test ok: ${path}"
  done
}

verify_release() { # release
  wait_healthy "$1" "$HEALTH_TIMEOUT" "${INFRA_SERVICES[@]}" "${APP_SERVICES[@]}" && smoke_test
}

run_migrations() { # release
  log "running database migrations"
  compose_with "$1" run --rm --no-TTY migrate
}

prune_images() {
  local prefix keep=() ref
  prefix="$(env_get IMAGE_PREFIX "$RELEASE_FILE")"
  [[ -n "$prefix" ]] || return 0
  keep+=("$(env_get IMAGE_TAG "$RELEASE_FILE")")
  [[ -f "$PREV_RELEASE_FILE" ]] && keep+=("$(env_get IMAGE_TAG "$PREV_RELEASE_FILE")")
  while read -r ref; do
    local tag="${ref##*:}" skip=0 k
    for k in "${keep[@]}"; do [[ "$tag" == "$k" ]] && skip=1; done
    if (( skip == 0 )); then docker image rm "$ref" >/dev/null 2>&1 && log "removed image $ref" || true; fi
  done < <(docker image ls --format '{{.Repository}}:{{.Tag}}' | grep -E "^${prefix}-(web|api|ingest|worker):" | grep -v ':<none>$' || true)
  docker image prune -f >/dev/null || true
}

rollout() { # release-file -> up + verify
  compose_with "$1" up -d --remove-orphans || return 1
  verify_release "$1"
}

cmd_deploy() {
  local tag="" prefix=""
  while (( $# )); do
    case "$1" in
      --tag) tag="${2:-}"; shift 2 ;;
      --prefix) prefix="${2:-}"; shift 2 ;;
      *) usage ;;
    esac
  done
  [[ -n "$tag" ]] || die "--tag is required" 2
  [[ -n "$prefix" ]] || prefix="$(env_get IMAGE_PREFIX "$RELEASE_FILE")"
  [[ -n "$prefix" ]] || die "--prefix is required on the first deploy" 2
  [[ "$prefix" =~ ^[a-z0-9./_-]+$ ]] || die "IMAGE_PREFIX must be lowercase (got $prefix)" 2

  preflight
  with_lock

  local current_tag current_prefix
  current_tag="$(env_get IMAGE_TAG "$RELEASE_FILE")"
  current_prefix="$(env_get IMAGE_PREFIX "$RELEASE_FILE")"
  log "deploying ${prefix}-*:${tag} (live: ${current_tag:-none})"

  write_release "$CANDIDATE_FILE" "$prefix" "$tag"

  log "pulling images"
  retry 3 10 compose_with "$CANDIDATE_FILE" pull --quiet || { record deploy "$tag" pull-failed; die "image pull failed"; }

  log "starting data services"
  compose_with "$CANDIDATE_FILE" up -d postgres redis
  wait_healthy "$CANDIDATE_FILE" 180 postgres redis || { record deploy "$tag" infra-unhealthy; die "postgres/redis not healthy"; }

  # Migrations run before any app container is replaced; on failure the old release keeps serving.
  if ! run_migrations "$CANDIDATE_FILE"; then
    record deploy "$tag" migrate-failed
    rm -f "$CANDIDATE_FILE"
    die "migrations failed; live release ${current_tag:-none} left untouched"
  fi

  # Promote: live -> prev, candidate -> live (skip the shuffle when re-deploying the live tag).
  if [[ -n "$current_tag" && "$current_tag" != "$tag" ]]; then
    write_release "$PREV_RELEASE_FILE" "$current_prefix" "$current_tag"
  fi
  mv -f "$CANDIDATE_FILE" "$RELEASE_FILE"

  log "rolling out"
  if rollout "$RELEASE_FILE"; then
    record deploy "$tag" ok
    log "release $tag is live"
    prune_images
    return 0
  fi

  record deploy "$tag" unhealthy
  if [[ -f "$PREV_RELEASE_FILE" && -n "$current_tag" && "$current_tag" != "$tag" ]]; then
    warn "release $tag failed health checks; rolling back to $current_tag"
    write_release "$RELEASE_FILE" "$current_prefix" "$current_tag"
    if rollout "$RELEASE_FILE"; then
      record rollback "$current_tag" ok
      die "deploy of $tag failed; rolled back to $current_tag"
    fi
    record rollback "$current_tag" unhealthy
    die "deploy of $tag failed AND rollback to $current_tag is unhealthy; manual action required"
  fi
  die "deploy of $tag failed and there is no previous release to roll back to"
}

cmd_rollback() {
  local tag="" prefix
  while (( $# )); do
    case "$1" in
      --tag) tag="${2:-}"; shift 2 ;;
      *) usage ;;
    esac
  done
  preflight
  with_lock
  prefix="$(env_get IMAGE_PREFIX "$RELEASE_FILE")"
  [[ -n "$prefix" ]] || die "no live release recorded in $RELEASE_FILE" 2
  local current; current="$(env_get IMAGE_TAG "$RELEASE_FILE")"
  if [[ -z "$tag" ]]; then
    tag="$(env_get IMAGE_TAG "$PREV_RELEASE_FILE")"
    prefix="$(env_get IMAGE_PREFIX "$PREV_RELEASE_FILE")"
  fi
  [[ -n "$tag" ]] || die "no previous release to roll back to (pass --tag <sha>)" 2
  [[ "$tag" != "$current" ]] || die "$tag is already live" 2

  log "rolling back $current -> $tag"
  write_release "$CANDIDATE_FILE" "$prefix" "$tag"
  retry 3 10 compose_with "$CANDIDATE_FILE" pull --quiet || die "image pull failed for $tag"
  write_release "$PREV_RELEASE_FILE" "$(env_get IMAGE_PREFIX "$RELEASE_FILE")" "$current"
  mv -f "$CANDIDATE_FILE" "$RELEASE_FILE"
  if rollout "$RELEASE_FILE"; then
    record rollback "$tag" ok
    log "release $tag is live (previous: $current)"
  else
    record rollback "$tag" unhealthy
    die "rollback to $tag is unhealthy"
  fi
}

cmd_status() {
  [[ -f "$RELEASE_FILE" ]] || die "no release deployed yet" 2
  log "live: $(env_get IMAGE_PREFIX "$RELEASE_FILE")-*:$(env_get IMAGE_TAG "$RELEASE_FILE")"
  [[ -f "$PREV_RELEASE_FILE" ]] && log "previous: $(env_get IMAGE_TAG "$PREV_RELEASE_FILE")"
  compose ps --format 'table {{.Service}}\t{{.Status}}\t{{.Image}}'
  [[ -f "$HISTORY_FILE" ]] && { echo; echo "recent releases:"; tail -n 10 "$HISTORY_FILE"; }
}

main() {
  local cmd="${1:-}"; shift || true
  case "$cmd" in
    deploy) cmd_deploy "$@" ;;
    rollback) cmd_rollback "$@" ;;
    status) cmd_status ;;
    migrate) preflight; with_lock; run_migrations "$RELEASE_FILE" ;;
    seed)
      preflight
      log "seeding (super-admin, feature flags, model prices, tutorials; no demo data in production)"
      compose run --rm --no-TTY migrate node packages/db/dist/scripts/seed.js ;;
    logs) compose logs -f --tail=200 "$@" ;;
    prune) prune_images ;;
    -h|--help|help|"") usage ;;
    *) usage ;;
  esac
}

main "$@"
