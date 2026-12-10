# syntax=docker/dockerfile:1.7
#
# Generic Node backend image for apps/api, apps/ingest and apps/worker.
#
#   docker build -f docker/backend.Dockerfile --build-arg APP=api    -t ecom-api .
#   docker build -f docker/backend.Dockerfile --build-arg APP=ingest -t ecom-ingest .
#   docker build -f docker/backend.Dockerfile --build-arg APP=worker -t ecom-worker .
#
# Build context = repository root (see /.dockerignore).
#
# Stages:
#   pruner   turbo prune @ecom/$APP --docker   -> minimal workspace (json/ manifests + full/ sources)
#   builder  pnpm install (all deps, cached) + turbo build of the app and its workspace deps
#   prod     pnpm install --prod against the same pruned lockfile (runtime node_modules only)
#   runtime  node:24-alpine, non-root, tini, built dist + prod node_modules, healthcheck
#
# Every image also carries @ecom/db (dist + SQL migrations), so the one-shot migration runs from the api image:
#   docker run --rm --env-file .env <api-image> node packages/db/dist/scripts/migrate.js
#   docker run --rm --env-file .env <api-image> node packages/db/dist/scripts/seed.js

ARG NODE_VERSION=24
ARG ALPINE_VARIANT=alpine

############################ base ############################
FROM node:${NODE_VERSION}-${ALPINE_VARIANT} AS base
ARG PNPM_VERSION=11.21.0
ARG TURBO_VERSION=2.11.14
ENV PNPM_HOME=/pnpm \
    PATH=/pnpm:$PATH \
    CI=true \
    TURBO_TELEMETRY_DISABLED=1 \
    NEXT_TELEMETRY_DISABLED=1
SHELL ["/bin/ash", "-eo", "pipefail", "-c"]
# libc6-compat: prebuilt native addons that expect glibc symbols (msgpackr-extract etc.)
RUN apk add --no-cache libc6-compat \
 && npm install -g --no-fund --no-audit "pnpm@${PNPM_VERSION}" "turbo@${TURBO_VERSION}"
WORKDIR /repo

############################ pruner ############################
FROM base AS pruner
ARG APP
RUN test -n "$APP" || (echo "build-arg APP is required (api | ingest | worker)" >&2; exit 1)
COPY . .
RUN turbo prune "@ecom/${APP}" --docker --out-dir=/pruned

############################ builder ############################
FROM base AS builder
ARG APP
# 1) manifests + lockfile only -> the install layer is cached until dependencies change
COPY --from=pruner /pruned/json/ ./
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    pnpm install --frozen-lockfile --prefer-offline --store-dir=/pnpm/store
# 2) sources (tsconfig.base.json is not part of turbo's pruned output but every package extends it)
COPY --from=pruner /pruned/full/ ./
COPY tsconfig.base.json ./
RUN turbo run build --filter="@ecom/${APP}..." --output-logs=errors-only
# 3) collect the runtime file tree (everything except node_modules) for the runtime stage
RUN mkdir -p /artifact \
 && tar --exclude='node_modules' --exclude='.turbo' --exclude='*.tsbuildinfo' -cf - apps packages \
    | tar -xf - -C /artifact

############################ prod deps ############################
FROM base AS prod
COPY --from=pruner /pruned/json/ ./
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    pnpm install --frozen-lockfile --prod --prefer-offline --store-dir=/pnpm/store \
 && rm -rf /repo/node_modules/.cache

############################ runtime ############################
FROM node:${NODE_VERSION}-${ALPINE_VARIANT} AS runtime
ARG APP
ARG APP_VERSION=dev
# Documentation only (EXPOSE); the real port comes from API_PORT / INGEST_PORT / WORKER_HEALTH_PORT.
ARG PORT=4000
LABEL org.opencontainers.image.title="ecom-ai-chat-${APP}" \
      org.opencontainers.image.description="Ecom AI Chat ${APP} service" \
      org.opencontainers.image.version="${APP_VERSION}" \
      org.opencontainers.image.licenses="UNLICENSED"

RUN apk add --no-cache tini libc6-compat \
 && addgroup -S -g 10001 app \
 && adduser -S -D -H -u 10001 -G app app

ENV NODE_ENV=production \
    APP=${APP} \
    APP_VERSION=${APP_VERSION} \
    LOG_PRETTY=false \
    NODE_OPTIONS="--enable-source-maps"

WORKDIR /app
# Code stays root-owned and read-only for the app user.
# runtime dependencies first (workspace layout preserved so pnpm's symlinks resolve) ...
COPY --from=prod /repo/ ./
# ... then the built packages (dist/, migrations/, package.json) on top
COPY --from=builder /artifact/ ./
COPY --chmod=0755 docker/healthcheck.mjs /usr/local/bin/healthcheck.mjs

USER 10001:10001
WORKDIR /app/apps/${APP}
EXPOSE ${PORT}

HEALTHCHECK --interval=15s --timeout=5s --start-period=30s --retries=5 \
  CMD ["node", "/usr/local/bin/healthcheck.mjs"]

ENTRYPOINT ["/sbin/tini", "--"]
CMD ["node", "dist/main.js"]
