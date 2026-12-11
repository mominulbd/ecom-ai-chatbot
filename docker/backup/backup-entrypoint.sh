#!/bin/sh
# cron (default): run pg-backup on $BACKUP_CRON (UTC; default 21:30 UTC = 03:30 Asia/Dhaka) in the foreground.
# anything else:  exec'd as-is (e.g. `pg-backup run`, `pg-backup list`, `pg-backup restore …`).
set -eu
if [ "${1:-cron}" = "cron" ]; then
  # Persist the container env for cron jobs (busybox crond starts jobs with an empty environment).
  export -p | grep -E 'export (PG|POSTGRES_|BACKUP_|AWS_|TZ)' >/etc/backup.env || true
  chmod 600 /etc/backup.env
  echo "${BACKUP_CRON} . /etc/backup.env; /usr/local/bin/pg-backup run >/proc/1/fd/1 2>/proc/1/fd/2" >/etc/crontabs/root
  echo "backup: scheduled '${BACKUP_CRON}' (UTC), keeping ${BACKUP_RETENTION_DAYS:-14} days locally, ${BACKUP_REMOTE_RETENTION_DAYS:-30} days remotely"
  exec crond -f -l 8 -L /dev/stderr
fi
exec "$@"
