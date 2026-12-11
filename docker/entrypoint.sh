#!/bin/sh
# Ecom AI Chat container entrypoint. First argument = role:
#   web        FrankenPHP on :8080 (HTTP, behind the edge Caddy)
#   horizon    queue workers (webhooks, ai, outbound, media, default)
#   reverb     websocket server on :${REVERB_SERVER_PORT:-8085}
#   scheduler  php artisan schedule:work
#   migrate    php artisan migrate --force (one-off, used by the deploy)
#   artisan …  any artisan command;  anything else is exec'd as-is
set -eu

role="${1:-web}"
[ "$#" -gt 0 ] && shift

log() { printf '{"time":"%s","level":"info","source":"entrypoint","role":"%s","message":"%s"}\n' \
  "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$role" "$*" >&2; }

# Caches are built from the runtime environment (.env is injected by compose), so they're created at start.
optimize() {
  if [ "${SKIP_OPTIMIZE:-false}" = "true" ]; then return 0; fi
  if ! php artisan optimize --no-ansi >/dev/null 2>&1; then
    log "artisan optimize failed; falling back to config/view cache only"
    php artisan optimize:clear --no-ansi >/dev/null 2>&1 || true
    php artisan config:cache --no-ansi >/dev/null
    php artisan view:cache --no-ansi >/dev/null 2>&1 || true
  fi
}

# Lets the healthcheck know what this container runs (PID 1 may be docker-init).
printf '%s\n' "$role" >/tmp/container-role 2>/dev/null || true

case "$role" in
  web)
    optimize
    log "starting FrankenPHP (version ${APP_VERSION:-dev})"
    exec frankenphp run --config /etc/frankenphp/Caddyfile --adapter caddyfile
    ;;
  horizon)
    optimize
    exec php artisan horizon
    ;;
  reverb)
    optimize
    exec php artisan reverb:start --host=0.0.0.0 --port="${REVERB_SERVER_PORT:-8085}" --no-interaction
    ;;
  scheduler)
    optimize
    exec php artisan schedule:work --no-interaction
    ;;
  migrate)
    optimize
    php artisan migrate --force --no-interaction "$@"
    # Horizon and Reverb read the new code only after a restart; the deploy recreates them.
    exit 0
    ;;
  artisan)
    exec php artisan "$@"
    ;;
  *)
    exec "$role" "$@"
    ;;
esac
