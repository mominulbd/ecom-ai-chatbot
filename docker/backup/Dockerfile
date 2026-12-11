# Nightly Postgres backups: pg_dump (v17, matches pgvector/pgvector:pg17) + AWS CLI for S3 / Cloudflare R2.
# Built on the VPS by `docker compose build backup` (tiny, cached); no registry needed.
FROM postgres:17-alpine
RUN apk add --no-cache aws-cli tini tzdata coreutils
COPY --chmod=755 pg-backup.sh /usr/local/bin/pg-backup
COPY --chmod=755 backup-entrypoint.sh /usr/local/bin/backup-entrypoint
ENV BACKUP_DIR=/backups BACKUP_CRON="30 21 * * *" TZ=UTC
VOLUME ["/backups"]
HEALTHCHECK --interval=60s --timeout=5s --retries=3 CMD pgrep crond >/dev/null || exit 1
ENTRYPOINT ["/sbin/tini", "--", "backup-entrypoint"]
CMD ["cron"]
