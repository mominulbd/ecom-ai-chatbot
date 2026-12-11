# syntax=docker/dockerfile:1
# =============================================================================
# Ecom AI Chat (Laravel 13, PHP 8.5) production image.
#
#   docker build -f docker/Dockerfile -t ecom-ai-chat .                 # app image (web/horizon/reverb/scheduler/migrate)
#   docker build -f docker/Dockerfile --target ssr -t ecom-ai-chat-ssr .  # Inertia SSR node server
#
# Stages:
#   base     FrankenPHP (Caddy + PHP 8.5, classic mode: no Octane, no app changes) + extensions
#   vendor   composer install --no-dev (cached), optimized autoloader, package discovery
#   assets   Node 24 + pnpm: `pnpm build:ssr` (client bundle + SSR bundle). Needs PHP because the Vite build
#            runs `php artisan wayfinder:generate` and reads lang/*.php.
#   app      runtime: non-root (uid 10001), opcache tuned, no dev deps, no node, healthcheck on /up
#   ssr      runtime for the Inertia SSR bundle `bootstrap/ssr/app.js` (node, non-root)
#   app      is the LAST stage, so a plain `docker build` produces the app image
#
# One image runs every PHP role; the role is the first argument (see docker/entrypoint.sh):
#   web (default) | horizon | reverb | scheduler | migrate | artisan <args> | <any command>
# =============================================================================

ARG FRANKENPHP_IMAGE=dunglas/frankenphp:1-php8.5-bookworm
ARG NODE_IMAGE=node:24-bookworm-slim

############################ node toolchain (copied into the assets stage) ############################
FROM ${NODE_IMAGE} AS node

############################ base ############################
FROM ${FRANKENPHP_IMAGE} AS base

# install-php-extensions ships with the FrankenPHP image. opcache is built into PHP 8.5.
# predis is what the app uses (REDIS_CLIENT=predis); the phpredis extension is installed too so
# REDIS_CLIENT=phpredis is a config-only switch.
RUN set -eux; \
    install-php-extensions pdo_pgsql pgsql intl gd zip pcntl bcmath redis exif sockets; \
    apt-get update; \
    apt-get install -y --no-install-recommends ca-certificates tzdata; \
    rm -rf /var/lib/apt/lists/*

ENV TZ=UTC \
    COMPOSER_ALLOW_SUPERUSER=1 \
    COMPOSER_NO_INTERACTION=1 \
    PHP_INI_SCAN_DIR=":/usr/local/etc/php/app.d"

COPY docker/php/app.ini /usr/local/etc/php/app.d/90-app.ini
WORKDIR /app

############################ vendor ############################
FROM base AS vendor
COPY --from=composer/composer:2-bin /composer /usr/bin/composer

COPY composer.json composer.lock ./
RUN --mount=type=cache,target=/root/.cache/composer \
    composer install --no-dev --prefer-dist --no-scripts --no-autoloader --no-progress

COPY . .
RUN set -eux; \
    rm -f bootstrap/cache/*.php public/hot; \
    composer dump-autoload --no-dev --optimize --no-scripts; \
    php artisan package:discover --ansi

############################ assets ############################
FROM base AS assets
COPY --from=node /usr/local/bin/node /usr/local/bin/node
COPY --from=node /usr/local/lib/node_modules /usr/local/lib/node_modules
ARG PNPM_VERSION=11.21.0
RUN set -eux; \
    ln -s ../lib/node_modules/npm/bin/npm-cli.js /usr/local/bin/npm; \
    ln -s ../lib/node_modules/npm/bin/npx-cli.js /usr/local/bin/npx; \
    npm install -g --no-fund --no-audit "pnpm@${PNPM_VERSION}"; \
    node --version; pnpm --version

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
RUN --mount=type=cache,target=/root/.local/share/pnpm/store \
    pnpm install --frozen-lockfile

COPY --from=vendor /app /app

# Baked into the client bundle (public by design). Reverb host/port/key come from the Inertia
# shared props at runtime, so they are NOT build args.
ARG VITE_APP_NAME="Ecom AI Chat"
ARG BUILD_SSR=true
ENV VITE_APP_NAME=${VITE_APP_NAME}
RUN set -eux; \
    if [ "$BUILD_SSR" = "true" ]; then pnpm run build:ssr; else pnpm run build; mkdir -p bootstrap/ssr; fi; \
    test -f public/build/manifest.json; \
    ls -la public/build bootstrap/ssr

############################ ssr (runtime) ############################
FROM ${NODE_IMAGE} AS ssr
ENV NODE_ENV=production
WORKDIR /app
# The Vite SSR bundle keeps bare imports of npm packages external, so it needs node_modules next to it.
COPY --from=assets --chown=root:root /app/node_modules /app/node_modules
COPY --from=assets --chown=root:root /app/package.json /app/package.json
COPY --from=assets --chown=root:root /app/bootstrap/ssr /app/bootstrap/ssr
USER node
EXPOSE 13714
HEALTHCHECK --interval=15s --timeout=5s --start-period=20s --retries=5 \
    CMD ["node", "-e", "fetch('http://127.0.0.1:13714/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]
CMD ["node", "bootstrap/ssr/app.js"]

############################ app (runtime) ############################
FROM base AS app

ARG APP_UID=10001
ARG APP_VERSION=dev
ENV APP_VERSION=${APP_VERSION} \
    APP_ENV=production \
    APP_DEBUG=false \
    LOG_CHANNEL=stderr \
    XDG_CONFIG_HOME=/tmp/caddy-config \
    XDG_DATA_HOME=/tmp/caddy-data \
    SERVER_PORT=8080

RUN set -eux; \
    useradd --uid "${APP_UID}" --user-group --home-dir /app --no-create-home --shell /usr/sbin/nologin app; \
    # Drop the file capability FrankenPHP ships with: we bind 8080, and caps break no-new-privileges.
    setcap -r /usr/local/bin/frankenphp || true; \
    rm -rf /etc/frankenphp/Caddyfile.d

COPY docker/php/opcache-prod.ini /usr/local/etc/php/app.d/95-opcache.ini
COPY docker/frankenphp/Caddyfile /etc/frankenphp/Caddyfile
COPY --chmod=755 docker/entrypoint.sh /usr/local/bin/app-entrypoint
COPY --chmod=755 docker/healthcheck.sh /usr/local/bin/app-healthcheck

# Code is root-owned and read-only for the app user; only storage/ and bootstrap/cache are writable.
COPY --from=vendor /app /app
COPY --from=assets /app/public/build /app/public/build
COPY --from=assets /app/bootstrap/ssr /app/bootstrap/ssr

RUN set -eux; \
    rm -rf tests .github docker deploy scripts docs packages node_modules public/hot resources/js \
           pnpm-lock.yaml pnpm-workspace.yaml tsconfig.json components.json .npmrc .editorconfig .dockerignore; \
    mkdir -p storage/app/public storage/app/private storage/framework/cache/data storage/framework/sessions \
             storage/framework/views storage/framework/testing storage/logs bootstrap/cache; \
    ln -sfn /app/storage/app/public /app/public/storage; \
    chown -R app:app storage bootstrap/cache; \
    chmod -R ug+rwX storage bootstrap/cache

USER app
EXPOSE 8080
STOPSIGNAL SIGTERM
HEALTHCHECK --interval=15s --timeout=5s --start-period=40s --retries=5 CMD ["app-healthcheck"]
ENTRYPOINT ["app-entrypoint"]
CMD ["web"]

