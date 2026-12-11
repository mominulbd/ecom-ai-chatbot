#!/bin/sh
# Container healthcheck. The entrypoint records the role in /tmp/container-role (see docker/entrypoint.sh).
set -eu

role="$(cat /tmp/container-role 2>/dev/null || echo unknown)"

# shellcheck disable=SC2016 # PHP code in single quotes on purpose
http_ok() {
  php -d error_reporting=0 -r '
    $ctx = stream_context_create(["http" => ["timeout" => 4, "ignore_errors" => true]]);
    $body = @file_get_contents($argv[1], false, $ctx);
    $status = isset($http_response_header[0]) ? (int) explode(" ", $http_response_header[0])[1] : 0;
    exit($body !== false && $status >= 200 && $status < 400 ? 0 : 1);
  ' "$1"
}

# shellcheck disable=SC2016
tcp_ok() {
  php -d error_reporting=0 -r '$s = @fsockopen("127.0.0.1", (int) $argv[1], $e, $m, 3); exit($s ? 0 : 1);' "$1"
}

# True when a running process' command line contains "artisan $1" (shell match: no grep, so no self-match).
pgrep_artisan() {
  for f in /proc/[0-9]*/cmdline; do
    cmd="$(tr '\0' ' ' <"$f" 2>/dev/null || true)"
    case "$cmd" in *"artisan $1"*) return 0 ;; esac
  done
  return 1
}

case "$role" in
  web) http_ok "http://127.0.0.1:${SERVER_PORT:-8080}/up" ;;
  horizon) php artisan horizon:status --no-ansi >/dev/null ;;
  reverb) tcp_ok "${REVERB_SERVER_PORT:-8085}" ;;
  scheduler) pgrep_artisan "schedule:work" ;;
  *) exit 0 ;;
esac
