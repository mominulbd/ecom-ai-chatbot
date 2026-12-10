# syntax=docker/dockerfile:1.7
#
# apps/web (Next.js App Router, output: "standalone").
#
#   docker build -f docker/web.Dockerfile \
#     --build-arg NEXT_PUBLIC_APP_URL=https://app.example.com -t ecom-web .
#
# Build context = repository root. NEXT_PUBLIC_* values are inlined into the client bundle at build time,
# so they are build args (GitHub Actions passes them from repository variables). Server-only settings
# (API_INTERNAL_URL, AUTH_COOKIE_PREFIX, APP_ENV, APP_VERSION) are read at runtime from the container env.

ARG NODE_VERSION=24

############################ base ############################
FROM node:${NODE_VERSION}-alpine AS base
ARG PNPM_VERSION=11.21.0
ARG TURBO_VERSION=2.11.14
ENV PNPM_HOME=/pnpm \
    PATH=/pnpm:$PATH \
    CI=true \
    TURBO_TELEMETRY_DISABLED=1 \
    NEXT_TELEMETRY_DISABLED=1
SHELL ["/bin/ash", "-eo", "pipefail", "-c"]
RUN apk add --no-cache libc6-compat \
 && npm install -g --no-fund --no-audit "pnpm@${PNPM_VERSION}" "turbo@${TURBO_VERSION}"
WORKDIR /repo

############################ pruner ############################
FROM base AS pruner
COPY . .
RUN turbo prune @ecom/web --docker --out-dir=/pruned

############################ builder ############################
FROM base AS builder
COPY --from=pruner /pruned/json/ ./
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    pnpm install --frozen-lockfile --prefer-offline --store-dir=/pnpm/store
COPY --from=pruner /pruned/full/ ./
COPY tsconfig.base.json ./

# Public (browser) configuration, inlined at build time.
ARG NEXT_PUBLIC_APP_URL=http://localhost:3000
ARG NEXT_PUBLIC_SUPPORT_EMAIL=support@ecomaichat.com
ARG NEXT_PUBLIC_GOOGLE_AUTH_ENABLED=true
ARG NEXT_PUBLIC_META_APP_ID=
ARG NEXT_PUBLIC_META_FLB_CONFIG_ID=
ARG NEXT_PUBLIC_META_WA_ES_CONFIG_ID=
# Server-side fallback rewrites (/api/v1, /api/auth -> api) are compiled into routes-manifest at build time.
# In production Caddy routes those paths straight to the api container; this only matters if web is hit directly.
ARG API_INTERNAL_URL=http://api:4000
ENV NODE_ENV=production \
    NEXT_PUBLIC_APP_URL=${NEXT_PUBLIC_APP_URL} \
    NEXT_PUBLIC_SUPPORT_EMAIL=${NEXT_PUBLIC_SUPPORT_EMAIL} \
    NEXT_PUBLIC_GOOGLE_AUTH_ENABLED=${NEXT_PUBLIC_GOOGLE_AUTH_ENABLED} \
    NEXT_PUBLIC_META_APP_ID=${NEXT_PUBLIC_META_APP_ID} \
    NEXT_PUBLIC_META_FLB_CONFIG_ID=${NEXT_PUBLIC_META_FLB_CONFIG_ID} \
    NEXT_PUBLIC_META_WA_ES_CONFIG_ID=${NEXT_PUBLIC_META_WA_ES_CONFIG_ID} \
    API_INTERNAL_URL=${API_INTERNAL_URL}

RUN --mount=type=cache,id=next-cache,target=/repo/apps/web/.next/cache \
    turbo run build --filter=@ecom/web... --output-logs=errors-only

# Assemble the standalone tree: server.js + traced node_modules, plus static assets and public/.
RUN mkdir -p /standalone \
 && cp -a apps/web/.next/standalone/. /standalone/ \
 && mkdir -p /standalone/apps/web/.next \
 && cp -a apps/web/.next/static /standalone/apps/web/.next/static \
 && if [ -d apps/web/public ]; then cp -a apps/web/public /standalone/apps/web/public; fi

############################ runtime ############################
FROM node:${NODE_VERSION}-alpine AS runtime
ARG APP_VERSION=dev
LABEL org.opencontainers.image.title="ecom-ai-chat-web" \
      org.opencontainers.image.description="Ecom AI Chat web app (Next.js standalone)" \
      org.opencontainers.image.version="${APP_VERSION}" \
      org.opencontainers.image.licenses="UNLICENSED"

RUN apk add --no-cache tini libc6-compat \
 && addgroup -S -g 10001 app \
 && adduser -S -D -H -u 10001 -G app app

ENV NODE_ENV=production \
    APP=web \
    APP_VERSION=${APP_VERSION} \
    NEXT_TELEMETRY_DISABLED=1 \
    HOSTNAME=0.0.0.0 \
    PORT=3000

WORKDIR /app
COPY --from=builder --chown=app:app /standalone/ ./
COPY --chmod=0755 docker/healthcheck.mjs /usr/local/bin/healthcheck.mjs

USER 10001:10001
EXPOSE 3000

HEALTHCHECK --interval=15s --timeout=5s --start-period=20s --retries=5 \
  CMD ["node", "/usr/local/bin/healthcheck.mjs"]

ENTRYPOINT ["/sbin/tini", "--"]
CMD ["node", "apps/web/server.js"]
