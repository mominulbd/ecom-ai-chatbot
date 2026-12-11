#!/usr/bin/env bash
# Shared helpers for scripts/{deploy,backup,restore}.sh (sourced, not executed). Runs ON the VPS.
# shellcheck shell=bash
# shellcheck disable=SC2034 # the state-file paths are used by the scripts that source this file

APP_DIR="${APP_DIR:-$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)}"
COMPOSE_FILE="${COMPOSE_FILE:-$APP_DIR/docker-compose.prod.yml}"
ENV_FILE="${ENV_FILE:-$APP_DIR/.env}"
RELEASE_FILE="$APP_DIR/.release.env"
PREV_RELEASE_FILE="$APP_DIR/.release.env.prev"
CANDIDATE_FILE="$APP_DIR/.release.env.next"
HISTORY_FILE="$APP_DIR/releases.log"

_ts() { date -u +%Y-%m-%dT%H:%M:%SZ; }
log() { printf '%s [%s] %s\n' "$(_ts)" "${LOG_TAG:-ops}" "$*"; }
warn() { printf '%s [%s] WARN %s\n' "$(_ts)" "${LOG_TAG:-ops}" "$*" >&2; }
die() { printf '%s [%s] ERROR %s\n' "$(_ts)" "${LOG_TAG:-ops}" "$1" >&2; exit "${2:-1}"; }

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

# docker compose bound to a given release file.
compose_with() {
  local release="$1"; shift
  docker compose -f "$COMPOSE_FILE" --project-directory "$APP_DIR" \
    --env-file "$ENV_FILE" --env-file "$release" "$@"
}
compose() { compose_with "$RELEASE_FILE" "$@"; }

retry() { # attempts delay cmd...
  local attempts="$1" delay="$2" n=1; shift 2
  until "$@"; do
    (( n >= attempts )) && return 1
    warn "attempt $n/$attempts failed: $*; retrying in ${delay}s"
    sleep "$delay"; n=$((n + 1))
  done
}

# Prints healthy|starting|unhealthy|running|exited|restarting|missing for a compose service.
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
  local deadline=$(( $(date +%s) + timeout )) svc state
  local -a pending
  while :; do
    pending=()
    for svc in "$@"; do
      state="$(service_state "$release" "$svc")"
      case "$state" in
        healthy|running) ;;
        unhealthy|exited|dead)
          warn "$svc is $state"
          compose_with "$release" logs --no-color --tail=80 "$svc" >&2 || true
          return 1 ;;
        *) pending+=("$svc:$state") ;;
      esac
    done
    (( ${#pending[@]} == 0 )) && return 0
    if (( $(date +%s) >= deadline )); then
      warn "timed out after ${timeout}s waiting for: ${pending[*]}"
      for svc in "${pending[@]}"; do compose_with "$release" logs --no-color --tail=80 "${svc%%:*}" >&2 || true; done
      return 1
    fi
    sleep 5
  done
}
