# Deploying Ecom AI Chat (single VPS, Docker Compose, GitHub Actions)

The whole L1 stack runs on one Linux VPS with Docker Compose. GitHub Actions builds the images, pushes them to the
GitHub Container Registry (GHCR) and deploys them over SSH. Caddy sits in front and gets HTTPS certificates on its own.

```
                       ┌──────────────────────────── VPS (/opt/ecom-ai-chat) ────────────────────────────┐
 browser / Meta ──443──▶ caddy ─┬─ /api/v1/*, /api/auth/* ─▶ api :4000 ──┐                                │
                        (TLS)   ├─ /webhooks/*            ─▶ ingest :4100 ┼─▶ postgres :5432 (pgvector)    │
                                ├─ /connection/*          ─▶ centrifugo :8000 (websocket)                 │
                                └─ everything else        ─▶ web :3000    └─▶ redis/valkey :6379 (AOF)     │
                                                              worker-core ─┘   (data network: no internet) │
                                                              worker-ai   ─┘                               │
                       └──────────────────────────────────────────────────────────────────────────────────┘
                       R2 (media, off-site backups), Meta Graph API and the LLM providers are reached over the internet.
```

| Service | Image | Purpose |
|---|---|---|
| `caddy` | `caddy:2-alpine` | TLS (Let's Encrypt), HTTP/3, routing. The only service that publishes ports (80, 443). |
| `web` | `ghcr.io/<owner>/<repo>-web` | Next.js standalone server: marketing, merchant app, `/admin` console. Gets no DB/AI/Meta secrets. |
| `api` | `…-api` | NestJS `/api/v1` and Better Auth `/api/auth`. |
| `ingest` | `…-ingest` | Meta webhooks (`/webhooks/meta`): verify the signature, store, enqueue, answer within 200 ms. |
| `worker-core` | `…-worker` | `WORKER_ROLES=inbound,outbound,media,playbooks,knowledge,usage,outbox,scheduler` |
| `worker-ai` | `…-worker` | `WORKER_ROLES=ai`. LLM replies run here, so a slow model can't hold up inbound or outbound work. |
| `migrate` | `…-api` | One-shot. Applies `packages/db` migrations and re-grants DML to the runtime role. App services wait for it to exit 0. |
| `centrifugo` | `centrifugo/centrifugo:v6` | Realtime. Only `/connection/*` is public; the server API stays on the internal network. |
| `postgres` | `pgvector/pgvector:pg17` | Tuned config, data checksums, `pg_stat_statements`, named volume. |
| `redis` | `valkey/valkey:8-alpine` | BullMQ and cache. Password, AOF + RDB, `noeviction`. |

Files:

| Path | What |
|---|---|
| `docker/backend.Dockerfile` | Builds api, ingest and worker (`--build-arg APP=…`): turbo prune → pnpm install → turbo build → prod-only deps → `node:24-alpine`, non-root (uid 10001), tini, healthcheck. |
| `docker/web.Dockerfile` | Next.js `output: "standalone"`. `NEXT_PUBLIC_*` values are build args. |
| `docker/healthcheck.mjs` | Container healthcheck for every Node image. It needs no curl. |
| `docker-compose.yml` | Local development infrastructure (see [Local development](#local-development)). |
| `deploy/docker-compose.prod.yml` | The production stack. |
| `deploy/Caddyfile`, `deploy/centrifugo/config.json` | Proxy and realtime config. |
| `deploy/env.prod.example` | Template for the `PROD_ENV_FILE` secret. |
| `scripts/vps-bootstrap.sh` | One-time server setup (Ubuntu 24.04). |
| `scripts/deploy.sh` | Release manager on the server: deploy, rollback, status, migrate, seed, logs. |
| `scripts/backup-postgres.sh` | Daily `pg_dump` with rotation and an optional upload to R2. Also restores. |
| `.github/workflows/ci.yml` | Lint, typecheck, migrate and test against Postgres + Valkey, build; infra checks; image builds on PRs. |
| `.github/workflows/deploy.yml` | CI, then build and push images, then deploy over SSH with automatic rollback. |

---

## 1. Pick a server

- **Size:** 4 vCPU, 8 GB RAM and 80+ GB SSD is enough for the private beta. The default container limits in
  `docker-compose.prod.yml` add up to about 7 GB.
- **Region:** pick one close to Bangladesh for low latency, for example Singapore or Mumbai.
- **OS:** Ubuntu 24.04 LTS, x86_64. For ARM servers, set the repository variable `IMAGE_PLATFORMS=linux/arm64`.
- **Access:** you need root SSH access with a key.

## 2. Bootstrap the server (once)

Create a dedicated SSH key pair for GitHub Actions on your laptop:

```bash
ssh-keygen -t ed25519 -N "" -C "github-actions-deploy" -f ./ecom_deploy_key
```

Copy `scripts/vps-bootstrap.sh` to the server and run it as root:

```bash
scp scripts/vps-bootstrap.sh root@<server-ip>:/root/
ssh root@<server-ip> "DEPLOY_SSH_PUBKEY='$(cat ecom_deploy_key.pub)' bash /root/vps-bootstrap.sh"
```

The script installs Docker Engine with the compose and buildx plugins, then creates the `deploy` user (in the docker
group, key-only login). It hardens sshd (no password login), turns on ufw for 22, 80, 443/tcp and 443/udp, sets up
fail2ban for sshd, unattended security upgrades, a 4 GB swap file, `vm.overcommit_memory=1`, THP off and UTC time. It
also creates `/opt/ecom-ai-chat`. At the end it prints the values for the GitHub secrets, including the
`VPS_KNOWN_HOSTS` line.

Options (environment variables): `SSH_PORT` (default 22), `SWAP_SIZE` (default 4G), `DISABLE_ROOT_LOGIN=true`,
`AUTO_REBOOT=true` and `AUTO_REBOOT_TIME=04:00`. If you change `SSH_PORT`, keep your current session open and test a
new connection before you log out.

> Docker-published ports bypass ufw. That is why only `caddy` publishes ports. Postgres, Redis and Centrifugo are
> never reachable from outside.

## 3. DNS

Create an `A` record (and `AAAA` if the server has IPv6) for your app domain, for example `app.ecomaichat.com`,
pointing at the server IP. Caddy requests the certificate on the first HTTPS request after the stack starts. Port 80
must be reachable for the ACME HTTP-01 challenge.

If you use Cloudflare, start with **DNS only** (grey cloud) until the first certificate is issued. After that you can
turn the proxy on with SSL mode **Full (strict)**. WebSockets work through Cloudflare.

## 4. GitHub configuration

### Environment `production` → secrets

Go to **Settings → Environments → New environment → `production`**. Add required reviewers there if you want a
manual approval gate before each deploy.

| Secret | Required | Value |
|---|---|---|
| `VPS_HOST` | yes | Server IP or hostname |
| `VPS_USER` | yes | `deploy` |
| `VPS_PORT` | no | SSH port (default `22`) |
| `VPS_SSH_KEY` | yes | Contents of the **private** key `ecom_deploy_key` |
| `VPS_KNOWN_HOSTS` | yes | Host key line(s) printed by the bootstrap, or `ssh-keyscan -p 22 <server-ip>`. Verify the fingerprint against the provider console. |
| `PROD_ENV_FILE` | yes | The full production `.env`. Start from `deploy/env.prod.example` (see below). |
| `GHCR_PULL_USER` | no | GitHub username that owns `GHCR_PULL_TOKEN` |
| `GHCR_PULL_TOKEN` | no | Classic PAT with only `read:packages`. Without it, the deploy logs in with the job's short-lived `GITHUB_TOKEN` and logs out afterwards. With it, the server stays logged in, so manual rollbacks can pull older images. |

### Repository variables (Settings → Secrets and variables → Actions → Variables)

These are build-time values. `NEXT_PUBLIC_*` values are compiled into the browser bundle, so they are public by
design. Never put a secret in them.

| Variable | Example | Used for |
|---|---|---|
| `APP_DOMAIN` | `app.ecomaichat.com` | Environment URL; default for `NEXT_PUBLIC_APP_URL` |
| `NEXT_PUBLIC_APP_URL` | `https://app.ecomaichat.com` | Canonical URL in the web bundle |
| `NEXT_PUBLIC_SUPPORT_EMAIL` | `support@ecomaichat.com` | Footer and error states |
| `NEXT_PUBLIC_GOOGLE_AUTH_ENABLED` | `true` | Shows or hides the Google sign-in button |
| `NEXT_PUBLIC_META_APP_ID` | `123…` | Facebook Login for Business (channel connect) |
| `NEXT_PUBLIC_META_FLB_CONFIG_ID` | `456…` | FLB configuration id |
| `NEXT_PUBLIC_META_WA_ES_CONFIG_ID` | `789…` | WhatsApp Embedded Signup configuration id |
| `IMAGE_PLATFORMS` | `linux/amd64` | Target architecture(s) |
| `VPS_APP_DIR` | `/opt/ecom-ai-chat` | Install directory on the server |

### Writing `PROD_ENV_FILE`

1. Copy `deploy/env.prod.example` and replace every `__generate_*__` placeholder:
   - passwords and secrets: `openssl rand -hex 32` (hex keeps database and Redis URLs valid)
   - `APP_ENCRYPTION_KEY`: `openssl rand -base64 32` (must decode to exactly 32 bytes)
2. Fill in R2, SMTP, Meta and AI provider keys.
3. Do **not** set `DATABASE_URL`, `DATABASE_MIGRATION_URL`, `REDIS_URL`, `CENTRIFUGO_API_URL`, `NODE_ENV` or
   `APP_VERSION`. The compose file derives them from `POSTGRES_PASSWORD`, `APP_DB_PASSWORD`, `REDIS_PASSWORD`,
   `DOMAIN` and the release tag. `APP_URL`, `API_PUBLIC_URL`, `INGEST_PUBLIC_URL` and `CENTRIFUGO_PUBLIC_URL` default to
   `https://$DOMAIN`.
4. Paste the whole file into the `PROD_ENV_FILE` secret. Each deploy writes it to `/opt/ecom-ai-chat/.env` with mode
   600.

#### Application variables worth checking

| Variable | Notes |
|---|---|
| `OPENAI_API_KEY` (+ optional `ANTHROPIC_API_KEY`, `GOOGLE_GENERATIVE_AI_API_KEY`) | Without at least one key the AI cannot reply, embed or transcribe: live chats get the polite fallback text and are handed to a human (`handoff_reason = ai_unavailable`), Test Lab shows a system note naming the missing key, and comment suggestions return `503 AI_UNAVAILABLE`. |
| `AI_MODEL_STANDARD` / `AI_MODEL_PRO` / `AI_MODEL_SMALL` / `AI_MODEL_FALLBACK` | One `provider:model` id or a comma-separated ordered list. `AI_MODEL_FALLBACK` is appended to every chain; providers without a key are skipped. |
| `META_APP_ID`, `META_APP_SECRET`, `META_WEBHOOK_VERIFY_TOKEN`, `META_FLB_CONFIG_ID`, `META_WA_ES_CONFIG_ID`, `INSTAGRAM_APP_ID`, `INSTAGRAM_APP_SECRET` | Meta app. The web container also receives `META_APP_ID`, `META_WA_ES_CONFIG_ID` and `META_GRAPH_VERSION` at runtime (Channels page). |
| `EMAIL_TRANSPORT=smtp`, `SMTP_URL`, `EMAIL_FROM` | Invitations, password reset and email verification (nodemailer). With `log` emails only appear in the API logs. |
| `S3_*`, `S3_PUBLIC_URL` | R2. `S3_PUBLIC_URL` must be a public base (custom domain or r2.dev) or product images and workspace logos will not display. |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Optional Google sign-in; set `NEXT_PUBLIC_GOOGLE_AUTH_ENABLED=true` too. |
| `WHATSAPP_SIGNUP_WEEKLY_CAP` | Meta's rolling 7-day Embedded Signup cap shown in the admin overview (default 10). |

#### Meta app settings (developers.facebook.com)

- Webhook callback URL: `https://$DOMAIN/webhooks/meta`, verify token = `META_WEBHOOK_VERIFY_TOKEN`
  (subscribe Page `messages`, `messaging_postbacks`, `message_echoes`, `feed`; Instagram `messages`, `comments`;
  WhatsApp `messages`).
- Valid OAuth redirect URIs: `https://$DOMAIN/channels/connect/facebook` and `https://$DOMAIN/channels/connect/instagram`
  (the latter also in the Instagram Login settings). Add `$DOMAIN` to the JS SDK allowed domains.
- Data deletion callback: `https://$DOMAIN/api/v1/meta/data-deletion`; deauthorize callback:
  `https://$DOMAIN/api/v1/meta/deauthorize`.
- Google OAuth redirect URI (if used): `https://$DOMAIN/api/auth/callback/google`.

> `POSTGRES_PASSWORD` and `APP_DB_PASSWORD` are applied only when the database volume is **first** created. To change
> them later, run `ALTER ROLE` inside Postgres first, then update the secret.

## 5. First deploy

1. Push to `main`, or run **Actions → Deploy → Run workflow**.
2. The workflow runs these steps:
   1. **CI**: lint, typecheck, migrations and tests against Postgres 17 + pgvector and Valkey, then build.
   2. **Build**: four images (`web`, `api`, `ingest`, `worker`) with buildx and the GitHub Actions layer cache, pushed
      to `ghcr.io/<owner>/<repo>-<svc>` with the tags `<git sha>` and `latest`.
   3. **Deploy** (environment `production`):
      - copy `docker-compose.prod.yml`, `Caddyfile`, the Centrifugo config, the Postgres init script and
        `scripts/{deploy,backup-postgres}.sh` to the server with scp
      - write `.env` from `PROD_ENV_FILE`
      - log the server in to GHCR and run `scripts/deploy.sh deploy --tag <sha> --prefix ghcr.io/<owner>/<repo>`
3. `deploy.sh` then works through these steps on the server:
   1. preflight checks (required files and secrets)
   2. `docker compose pull` (retried)
   3. start postgres and redis, then wait until they are healthy
   4. run **`migrate`** as a one-shot. If it fails, the live release keeps running and nothing else changes.
   5. promote the release (`.release.env` ← new tag, `.release.env.prev` ← old tag)
   6. `docker compose up -d --remove-orphans`
   7. wait until every container reports `healthy`
   8. smoke-test `https://$DOMAIN/api/v1/health` and `/api/health` through Caddy on the loopback
   9. **if any check fails, roll back to the previous tag automatically** and fail the job
   10. on success, prune old app images; the current and previous tags are kept for fast rollback
4. Seed the platform data once. This upserts the super-admin from `SEED_SUPERADMIN_*`, feature flags, model prices and
   the six Bangla tutorials. No demo workspace is created in production.

   ```bash
   ssh deploy@<server> /opt/ecom-ai-chat/scripts/deploy.sh seed
   ```

   Sign in at `https://<domain>/login` with `SEED_SUPERADMIN_EMAIL`, open `/admin`, and change the password.
5. Set up the Meta app:
   - Webhook callback URL: `https://<domain>/webhooks/meta`
   - Verify token: `META_WEBHOOK_VERIFY_TOKEN`
   - OAuth redirect and data-deletion callbacks are served by the API under `https://<domain>/api/v1/…`. See
     `docs/research/03-…` to `05-…`.
6. Google OAuth redirect URI: `https://<domain>/api/auth/callback/google`.

Concurrent deploys never overlap. The workflow uses the concurrency group `deploy-production` without cancellation,
and `deploy.sh` also holds a `flock`.

## 6. Rollback

**Automatic:** a release that fails its health checks is rolled back by `deploy.sh`, and the job goes red.

**From GitHub:** go to **Actions → Deploy → Run workflow** and set `image_tag` to the git sha you want. CI and the
build are skipped, the images are checked in GHCR, and the normal deploy runs.

**On the server (fastest, no GitHub needed):**

```bash
ssh deploy@<server>
cd /opt/ecom-ai-chat
scripts/deploy.sh status                 # live + previous tag, container health, last releases
scripts/deploy.sh rollback               # back to the previous release
scripts/deploy.sh rollback --tag <sha>   # any earlier tag (must be pullable or still local)
```

> **Migrations are not rolled back.** Rolling back swaps images only. Keep every migration backward compatible with
> the previous release (expand → deploy → contract): add nullable columns or new tables first, and drop or rename
> only in a later release. If a migration has to be undone, write a new forward migration.

## 7. Backups

```bash
ssh deploy@<server>
/opt/ecom-ai-chat/scripts/backup-postgres.sh install-cron   # daily 03:30 Asia/Dhaka (21:30 UTC)
/opt/ecom-ai-chat/scripts/backup-postgres.sh backup         # run one now
/opt/ecom-ai-chat/scripts/backup-postgres.sh list
```

- Each run writes `backups/ecom-<UTC stamp>.dump` (`pg_dump` custom format), a `.sha256` file, and
  `globals-<stamp>.sql` (roles without passwords). It checks the archive with `pg_restore --list` and deletes local
  files older than `BACKUP_RETENTION_DAYS` (default 14).
- **Off-site copy (recommended):** set `BACKUP_S3_BUCKET`, `BACKUP_S3_ENDPOINT`
  (`https://<account_id>.r2.cloudflarestorage.com`), `BACKUP_S3_ACCESS_KEY_ID` and `BACKUP_S3_SECRET_ACCESS_KEY` in
  `PROD_ENV_FILE`. Use a separate R2 bucket and an API token scoped to that bucket only. Add an R2 lifecycle rule for
  remote retention, for example 30 days.
- The log is in `/opt/ecom-ai-chat/backup.log` and is rotated weekly.
- Redis data (queues) is persisted with AOF on the `redisdata` volume. It is not backed up, because queues rebuild from
  Postgres state and Meta retries webhooks.

**Restore** (destructive: stops the apps, recreates the database, re-applies migrations and grants, restarts):

```bash
scripts/backup-postgres.sh restore backups/ecom-20270115T213000Z.dump --yes
```

Test a restore every month on a scratch server.

## 8. Logs and operations

```bash
cd /opt/ecom-ai-chat
scripts/deploy.sh logs api worker-ai        # follow logs (JSON, pino)
scripts/deploy.sh status
alias dc='docker compose -f docker-compose.prod.yml --env-file .env --env-file .release.env'
dc ps
dc logs --since 1h ingest | grep '"level":50'   # errors only (pino level 50)
dc restart worker-core
dc exec postgres psql -U postgres ecom
dc exec redis valkey-cli info memory
docker stats
```

- Container logs use the `json-file` driver with rotation: 20 MB × 5 files per container, compressed.
- Caddy access logs are JSON on stdout: `dc logs caddy`.
- Health endpoints: `https://<domain>/api/v1/health` (API, Postgres and Redis checks) and `https://<domain>/api/health`
  (web liveness).
- **Changing configuration:** update the `PROD_ENV_FILE` secret, then run **Deploy** with `image_tag` set to the live
  sha (`scripts/deploy.sh status` shows it). The `.env` is rewritten and the containers are recreated.
- **Rotating secrets:**
  - `APP_ENCRYPTION_KEY`: use `APP_ENCRYPTION_KEY_PREVIOUS` during the rotation.
  - `META_APP_SECRET`: use `META_APP_SECRET_PREVIOUS`.
  - Centrifugo HMAC: update the secret and redeploy. Clients reconnect with new tokens.

## 9. Scaling notes

The single VPS is right for L1. Scale in this order:

1. **Vertical first.** Resize the VPS, then raise the limits in `PROD_ENV_FILE` (`API_MEMORY`, `WORKER_AI_CPUS`,
   `PG_SHARED_BUFFERS` ≈ 25% of RAM, `PG_EFFECTIVE_CACHE_SIZE` ≈ 50–75%, `REDIS_MAXMEMORY`, …).
2. **Worker concurrency.** `WORKER_AI_CONCURRENCY` is bounded by LLM rate limits; `WORKER_CORE_CONCURRENCY` by the
   Meta per-page send limits.
3. **More worker processes.** Add services that copy `worker-ai`, or run with a split `WORKER_CORE_ROLES` (for example
   `inbound,outbound` in one service and `media,knowledge,playbooks,usage,outbox` in another). Only **one** process may
   run the `scheduler` role.
4. **Managed Postgres.** Move to a managed Postgres 17 with pgvector in the same region, point `DATABASE_URL` and
   `DATABASE_MIGRATION_URL` at it (override in `PROD_ENV_FILE` and remove the derived values from the compose file),
   and drop the `postgres` service. Keep the runtime role non-superuser and without `BYPASSRLS`.
5. **Second VPS for workers.** Workers only need Postgres, Redis, Centrifugo's API and the internet. Before you split
   hosts, put Postgres and Redis on a private network.
6. **Multiple Centrifugo nodes.** Switch the engine to Redis (`CENTRIFUGO_ENGINE_TYPE=redis`,
   `CENTRIFUGO_ENGINE_REDIS_ADDRESS=redis://:<password>@redis:6379/1`). With the memory engine, history and presence
   live in one process.
7. **API replicas.** `docker compose up -d --scale api=2` works because no service sets `container_name`. Caddy
   resolves `api` through Docker DNS. Use `dynamic a` upstreams in the Caddyfile for proper load balancing.
8. **Beyond one host:** the research plan's target is managed container hosting (research/10 §9).

## Local development

```bash
cp .env.example .env              # dev defaults already match docker-compose.yml
docker compose up -d              # postgres (pgvector), valkey, centrifugo v6, minio + bucket, mailpit
pnpm install
pnpm db:migrate && pnpm db:seed
pnpm dev
```

| Service | URL |
|---|---|
| Postgres | `postgres://postgres:postgres@localhost:5432/ecom` (runtime role `ecom_app` / `ecom_app_password`) |
| Valkey | `redis://localhost:6379` |
| Centrifugo | `ws://localhost:8000/connection/websocket`, admin UI http://localhost:8000 (dev only, insecure) |
| MinIO | S3 API http://localhost:9000, console http://localhost:9001 (`minioadmin` / `minioadmin`), bucket `ecom-media` |
| Mailpit | SMTP `localhost:1025`, UI http://localhost:8025. Set `EMAIL_TRANSPORT=smtp` and `SMTP_URL=smtp://localhost:1025` to use it. |

MinIO no longer publishes images to Docker Hub or Quay, so the dev stack uses Chainguard's MinIO build
(`cgr.dev/chainguard/minio`). Production uses Cloudflare R2.

Build and run the production images locally:

```bash
docker build -f docker/backend.Dockerfile --build-arg APP=api -t ecom-api .
docker build -f docker/web.Dockerfile --build-arg NEXT_PUBLIC_APP_URL=http://localhost:3000 -t ecom-web .
docker run --rm --env-file .env --network host ecom-api node packages/db/dist/scripts/migrate.js
```

## Troubleshooting

| Symptom | Check |
|---|---|
| Certificate not issued | DNS A record points at the server; port 80 is open (`ufw status`); Cloudflare proxy is off for the first issuance; `dc logs caddy`. |
| Deploy fails at "migrations failed" | `dc run --rm migrate` shows the SQL error. The live release keeps serving. |
| `service is unhealthy` during deploy | `deploy.sh` prints the last 60 log lines of that service. The usual cause is a bad `.env` value; every app validates its env with zod at startup and lists each problem. |
| `permission denied` for a table at runtime | The runtime role is missing its grants. Run `scripts/deploy.sh migrate`, which re-grants. After restoring onto a new volume, create the role with `packages/db/sql/create-app-role.sql`. |
| Realtime does not connect | `CENTRIFUGO_ALLOWED_ORIGINS` must include the app origin; `CENTRIFUGO_TOKEN_HMAC_SECRET` must match between the API and Centrifugo (both come from `.env`). |
| Pull `denied` on the server | The GHCR login expired. Set `GHCR_PULL_TOKEN`, or run `docker login ghcr.io` with a `read:packages` PAT. |
