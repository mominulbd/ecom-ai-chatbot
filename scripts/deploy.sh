#!/usr/bin/env bash
# =============================================================================
# Ecom AI Chat: release manager. Runs ON the VPS (/opt/ecom-ai-chat/scripts/deploy.sh); GitHub Actions calls it.
#
#   deploy.sh deploy --tag <sha> [--image ghcr.io/<owner>/<repo>]   pull, migrate, roll out, verify, auto-rollback
#   deploy.sh rollback [--tag <sha>]                                 back to the previous (or a given) release
#   deploy.sh status                                                 live release, container health, history
#   deploy.sh migrate                                                run migrations for the live release
#   deploy.sh artisan <args...>                                      one-off artisan command (e.g. db:seed --force)
#   deploy.sh logs [service...]                                      follow logs (default: all)
#   deploy.sh prune                                                  remove app images except live + previous
#
# State in $APP_DIR: .env (secrets), .release.env (IMAGE + IMAGE_TAG live), .release.env.prev (rollback target),
# releases.log (history). Concurrent runs are serialized with flock.
# Exit codes: 0 ok, 1 failed (rolled back when possible), 2 usage/preflight error.
# =============================================================================
set -Eeuo pipefail

LOG_TAG=deploy
# shellcheck source=scripts/lib.sh
. "$(dirname "${BASH_SOURCE[0]}")/lib.sh"

LOCK_FILE="$APP_DIR/.deploy.lock"
HEALTH_TIMEOUT="${HEALTH_TIMEOUT:-300}"
APP_SERVICES=(app horizon reverb scheduler ssr)
INFRA_SERVICES=(postgres valkey caddy backup)

usage() { sed -n '3,16p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'; exit 2; }

write_release() { # file image tag
  local tmp; tmp="$(mktemp "$APP_DIR/.release.XXXXXX")"
  printf 'IMAGE=%s\nIMAGE_TAG=%s\n' "$2" "$3" >"$tmp"
  chmod 600 "$tmp"
  mv -f "$tmp" "$1"
}

record() { printf '%s\t%s\t%s\t%s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$1" "$2" "$3" >>"$HISTORY_FILE"; }

preflight() {
  command -v docker >/dev/null || die "docker is not installed" 2
  docker compose version >/dev/null 2>&1 || die "docker compose plugin is not installed" 2
  command -v curl >/dev/null || die "curl is not installed" 2
  local f
  for f in "$COMPOSE_FILE" "$ENV_FILE" "$APP_DIR/Caddyfile" "$APP_DIR/backup/Dockerfile" "$APP_DIR/postgres/initdb/10-extensions.sh"; do
    [[ -f "$f" ]] || die "missing $f" 2
  done
  local k
  for k in DOMAIN ACME_EMAIL APP_KEY POSTGRES_PASSWORD REDIS_PASSWORD REVERB_APP_ID REVERB_APP_KEY REVERB_APP_SECRET; do
    [[ -n "$(env_get "$k" "$ENV_FILE")" ]] || die "$k is empty in $ENV_FILE" 2
  done
  chmod 600 "$ENV_FILE" || true
  mkdir -p "$APP_DIR/backups" && chmod 700 "$APP_DIR/backups"
}

with_lock() {
  if ! command -v flock >/dev/null; then warn "flock not installed: deploys are not serialized"; return 0; fi
  exec 9>"$LOCK_FILE"
  if ! flock -n 9; then
    log "another deploy is running; waiting for the lock"
    flock 9
  fi
}

# End-to-end checks through Caddy on the loopback (-k: works before the certificate exists).
smoke_test() {
  local domain port key ok code scheme="https" site
  domain="$(env_get DOMAIN "$ENV_FILE")"
  port="$(env_get HTTPS_PORT "$ENV_FILE")"; port="${port:-443}"
  key="$(env_get REVERB_APP_KEY "$ENV_FILE")"
  site="$(env_get SITE_ADDRESS "$ENV_FILE")"
  if [[ "$site" == http://* ]]; then # plain-HTTP test stacks only
    scheme="http"; port="$(env_get HTTP_PORT "$ENV_FILE")"; port="${port:-80}"
  fi

  ok=0
  for _ in $(seq 1 12); do
    if curl -fsS -k --max-time 10 --resolve "${domain}:${port}:127.0.0.1" "${scheme}://${domain}:${port}/up" >/dev/null 2>&1; then
      ok=1; break
    fi
    sleep 5
  done
  (( ok == 1 )) || { warn "smoke test failed: ${scheme}://${domain}:${port}/up"; return 1; }
  log "smoke test ok: /up"

  # Reverb: a websocket upgrade must answer 101 Switching Protocols.
  code="$(curl -sk --max-time 5 --http1.1 --resolve "${domain}:${port}:127.0.0.1" -o /dev/null -w '%{http_code}' \
    -H 'Connection: Upgrade' -H 'Upgrade: websocket' -H 'Sec-WebSocket-Version: 13' \
    -H 'Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==' \
    "${scheme}://${domain}:${port}/app/${key}?protocol=7&client=js&version=8.4.0" || true)"
  [[ "$code" == "101" ]] || { warn "smoke test failed: Reverb websocket upgrade returned ${code:-nothing}"; return 1; }
  log "smoke test ok: Reverb websocket (101)"
}

verify_release() { # release
  wait_healthy "$1" "$HEALTH_TIMEOUT" "${INFRA_SERVICES[@]}" "${APP_SERVICES[@]}" && smoke_test
}

run_migrations() { # release
  log "running database migrations (one-off container)"
  compose_with "$1" run --rm --no-TTY migrate
}

# Rolling restart: web first (Caddy retries for 15 s while it restarts), then graceful worker restarts.
rollout() { # release
  local release="$1"
  compose_with "$release" up -d --no-deps app ssr || return 1
  wait_healthy "$release" 120 app || return 1
  # Horizon: finish in-flight jobs, then come back on the new image. Reverb: drain and restart.
  compose_with "$release" exec -T horizon php artisan horizon:terminate >/dev/null 2>&1 || true
  compose_with "$release" exec -T reverb php artisan reverb:restart >/dev/null 2>&1 || true
  compose_with "$release" up -d --remove-orphans || return 1
  verify_release "$release"
}

prune_images() {
  local image keep=() ref tag k skip
  image="$(env_get IMAGE "$RELEASE_FILE")"
  [[ -n "$image" ]] || return 0
  keep+=("$(env_get IMAGE_TAG "$RELEASE_FILE")")
  [[ -f "$PREV_RELEASE_FILE" ]] && keep+=("$(env_get IMAGE_TAG "$PREV_RELEASE_FILE")")
  while read -r ref; do
    tag="${ref##*:}"; skip=0
    for k in "${keep[@]}"; do [[ "$tag" == "$k" ]] && skip=1; done
    if (( skip == 0 )); then docker image rm "$ref" >/dev/null 2>&1 && log "removed image $ref" || true; fi
  done < <(docker image ls --format '{{.Repository}}:{{.Tag}}' | grep -E "^${image}(-ssr)?:" | grep -v ':<none>$' || true)
  docker image prune -f >/dev/null || true
}

cmd_deploy() {
  local tag="" image=""
  while (( $# )); do
    case "$1" in
      --tag) tag="${2:-}"; shift 2 ;;
      --image) image="${2:-}"; shift 2 ;;
      *) usage ;;
    esac
  done
  [[ -n "$tag" ]] || die "--tag is required" 2
  [[ "$tag" =~ ^[A-Za-z0-9._-]{1,128}$ ]] || die "invalid tag '$tag'" 2
  [[ -n "$image" ]] || image="$(env_get IMAGE "$RELEASE_FILE")"
  [[ -n "$image" ]] || die "--image is required on the first deploy" 2
  [[ "$image" =~ ^[a-z0-9./_-]+$ ]] || die "IMAGE must be lowercase (got $image)" 2

  preflight
  with_lock

  local current_tag current_image
  current_tag="$(env_get IMAGE_TAG "$RELEASE_FILE")"
  current_image="$(env_get IMAGE "$RELEASE_FILE")"
  log "deploying ${image}:${tag} (live: ${current_tag:-none})"
  write_release "$CANDIDATE_FILE" "$image" "$tag"

  if [[ "${SKIP_PULL:-false}" == "true" ]]; then
    warn "SKIP_PULL=true: using local images (testing only)"
  else
    log "pulling images"
    retry 3 10 compose_with "$CANDIDATE_FILE" pull --quiet --ignore-buildable \
      || { record deploy "$tag" pull-failed; die "image pull failed"; }
  fi
  compose_with "$CANDIDATE_FILE" build --quiet backup || { record deploy "$tag" build-failed; die "backup image build failed"; }

  log "starting data services"
  compose_with "$CANDIDATE_FILE" up -d postgres valkey
  wait_healthy "$CANDIDATE_FILE" 180 postgres valkey || { record deploy "$tag" infra-unhealthy; die "postgres/valkey not healthy"; }

  # Migrations run before any app container is replaced; on failure the live release keeps serving.
  # Keep migrations backward compatible (expand -> deploy -> contract) so the old code survives them.
  if ! run_migrations "$CANDIDATE_FILE"; then
    record deploy "$tag" migrate-failed
    rm -f "$CANDIDATE_FILE"
    die "migrations failed; live release ${current_tag:-none} left untouched"
  fi

  local old_prev=""
  [[ -f "$PREV_RELEASE_FILE" ]] && old_prev="$(cat "$PREV_RELEASE_FILE")"
  if [[ -n "$current_tag" && "$current_tag" != "$tag" ]]; then
    write_release "$PREV_RELEASE_FILE" "$current_image" "$current_tag"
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
  if [[ -n "$current_tag" && "$current_tag" != "$tag" ]]; then
    warn "release $tag failed health checks; rolling back to $current_tag"
    write_release "$RELEASE_FILE" "$current_image" "$current_tag"
    # The failed release never became "previous": restore the rollback target we had before.
    if [[ -n "$old_prev" ]]; then printf '%s\n' "$old_prev" >"$PREV_RELEASE_FILE"; else rm -f "$PREV_RELEASE_FILE"; fi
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
  local tag="" image current
  while (( $# )); do
    case "$1" in
      --tag) tag="${2:-}"; shift 2 ;;
      *) usage ;;
    esac
  done
  preflight
  with_lock
  image="$(env_get IMAGE "$RELEASE_FILE")"
  [[ -n "$image" ]] || die "no live release recorded in $RELEASE_FILE" 2
  current="$(env_get IMAGE_TAG "$RELEASE_FILE")"
  if [[ -z "$tag" ]]; then
    tag="$(env_get IMAGE_TAG "$PREV_RELEASE_FILE")"
    image="$(env_get IMAGE "$PREV_RELEASE_FILE")"
  fi
  [[ -n "$tag" ]] || die "no previous release to roll back to (pass --tag <sha>)" 2
  [[ "$tag" != "$current" ]] || die "$tag is already live" 2

  log "rolling back $current -> $tag (images only; migrations are NOT reverted)"
  write_release "$CANDIDATE_FILE" "$image" "$tag"
  retry 3 10 compose_with "$CANDIDATE_FILE" pull --quiet --ignore-buildable || die "image pull failed for $tag"
  write_release "$PREV_RELEASE_FILE" "$(env_get IMAGE "$RELEASE_FILE")" "$current"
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
  log "live: $(env_get IMAGE "$RELEASE_FILE"):$(env_get IMAGE_TAG "$RELEASE_FILE")"
  [[ -f "$PREV_RELEASE_FILE" ]] && log "previous: $(env_get IMAGE_TAG "$PREV_RELEASE_FILE")"
  compose ps --format 'table {{.Service}}\t{{.Status}}\t{{.Image}}'
  if [[ -f "$HISTORY_FILE" ]]; then echo; echo "recent releases:"; tail -n 10 "$HISTORY_FILE"; fi
}

main() {
  local cmd="${1:-}"; shift || true
  case "$cmd" in
    deploy) cmd_deploy "$@" ;;
    rollback) cmd_rollback "$@" ;;
    status) cmd_status ;;
    migrate) preflight; with_lock; run_migrations "$RELEASE_FILE" ;;
    artisan) preflight; compose run --rm --no-TTY migrate artisan "$@" ;;
    logs) compose logs -f --tail=200 "$@" ;;
    prune) prune_images ;;
    *) usage ;;
  esac
}

main "$@"
