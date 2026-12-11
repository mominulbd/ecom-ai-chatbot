# Deploying Ecom AI Chat (one VPS, Docker Compose, GitHub Actions)

The whole stack runs on one Linux VPS with Docker Compose. GitHub Actions tests every change, builds the images,
pushes them to the GitHub Container Registry (GHCR) and deploys them over SSH. Caddy sits in front and gets the HTTPS
certificate by itself.

```
                    ┌──────────────────────── VPS  /opt/ecom-ai-chat ─────────────────────────┐
browser / Meta ─443─▶ caddy ─┬─ /app/*, /apps/*  ─▶ reverb :8085  (websockets, Pusher protocol)  │
  (TLS, HTTP/3)              └─ everything else  ─▶ app :8080     (FrankenPHP: Laravel web,       │
                                                     │             /api/v1, /webhooks/meta, /horizon)
                                                     └─127.0.0.1:13714─▶ ssr :13714 (Inertia SSR)  │
                             horizon  (queues: webhooks · ai · outbound · media · default)          │
                             scheduler (php artisan schedule:work)                                  │
                             postgres 17 + pgvector · valkey  ◀── internal network, no internet     │
                             backup   (nightly pg_dump → ./backups + Cloudflare R2)                 │
                    └───────────────────────────────────────────────────────────────────────────┘
```

| Service | Image | What it does |
|---|---|---|
| `caddy` | `caddy:2-alpine` | TLS (Let's Encrypt), HTTP/3, routing. **The only container with public ports** (80, 443). |
| `app` | `ghcr.io/<owner>/<repo>:<sha>` | FrankenPHP (Caddy + PHP 8.5 in one process) serving Laravel on :8080. |
| `horizon` | same image | Queue workers (`php artisan horizon`). Supervisors are in `config/horizon.php`. |
| `reverb` | same image | Websocket server (`php artisan reverb:start`). |
| `scheduler` | same image | `php artisan schedule:work` (channel health, rollups, token refresh). |
| `ssr` | `ghcr.io/<owner>/<repo>-ssr:<sha>` | Inertia server-side rendering (node). If it is down, pages still work (client rendering). |
| `migrate` | same image | One-off `php artisan migrate --force`, run by the deploy before the new code goes live. |
| `postgres` | `pgvector/pgvector:pg17` | Database (pgvector, pg_trgm, pg_stat_statements). |
| `valkey` | `valkey/valkey:8-alpine` | Queues, cache, Horizon metrics. Password, AOF on, never evicts. |
| `backup` | built on the server from `docker/backup` | Nightly `pg_dump` with local + R2 retention. |

Files in the repo:

| Path | What |
|---|---|
| `docker/Dockerfile` | Multi-stage build: composer (no dev) → pnpm `build:ssr` → PHP 8.5 runtime (non-root uid 10001, opcache, healthcheck) and the `ssr` image. |
| `docker/entrypoint.sh`, `docker/healthcheck.sh` | Roles (`web`, `horizon`, `reverb`, `scheduler`, `migrate`, `artisan …`) and their health checks. |
| `docker/frankenphp/Caddyfile`, `docker/php/*.ini` | In-container web server and PHP settings. |
| `docker/backup/` | Backup image (`pg-backup run / list / fetch / restore`). |
| `deploy/docker-compose.prod.yml` | The production stack. |
| `deploy/Caddyfile` | Edge proxy. |
| `deploy/env.prod.example` | Template for the `PROD_ENV_FILE` secret. |
| `scripts/server-bootstrap.sh` | One-time server setup (Ubuntu 24.04). |
| `scripts/deploy.sh` | Release manager on the server: deploy, rollback, status, migrate, artisan, logs. |
| `scripts/backup.sh`, `scripts/restore.sh` | Backups now / list / fetch, and a full restore. |
| `.github/workflows/ci.yml` | Pull requests: Pint, PHPStan, Pest on Postgres + Valkey, types, lint, build, infra lint, Docker build. |
| `.github/workflows/deploy.yml` | Push to `main`: CI → build + push images → deploy over SSH with automatic rollback. |

---

## 1. Pick a server

- **Size for ~50 merchants:** **4 vCPU, 8 GB RAM, 160 GB NVMe SSD.** The container memory limits in
  `docker-compose.prod.yml` add up to about 8 GB, with a 4 GB swap file as a cushion. AI replies run at the LLM
  providers, so CPU is mostly PHP and Postgres. Move to 8 vCPU / 16 GB when you pass ~100 active merchants or
  Horizon shows queue wait times above a few seconds.
  Good options: Hetzner CPX41 / CCX23 (Singapore), DigitalOcean or Vultr (Singapore or Bangalore/Mumbai).
- **Region:** Singapore or Mumbai (low latency to Bangladesh).
- **OS:** Ubuntu 24.04 LTS, x86_64. (For ARM set the repository variable `IMAGE_PLATFORMS=linux/arm64`.)
- Turn on the provider's **snapshots/backups** too (a cheap second safety net).

## 2. Bootstrap the server (once)

On your laptop, create an SSH key just for GitHub Actions:

```bash
ssh-keygen -t ed25519 -N "" -C "github-actions-deploy" -f ./ecom_deploy_key
```

Copy the bootstrap script to the server and run it as root:

```bash
scp scripts/server-bootstrap.sh root@<server-ip>:/root/
ssh root@<server-ip> "DEPLOY_SSH_PUBKEY='$(cat ecom_deploy_key.pub)' bash /root/server-bootstrap.sh"
```

It installs Docker (with compose), creates the `deploy` user (docker group, key login only), turns off password SSH
logins, enables the ufw firewall (SSH, 80, 443), fail2ban for SSH, automatic security updates, a 4 GB swap file and
kernel settings for Postgres/Valkey, and creates `/opt/ecom-ai-chat`. At the end it prints the values for the GitHub
secrets, including the `VPS_KNOWN_HOSTS` line. It is safe to run again.

Options (environment variables): `SSH_PORT` (22), `SWAP_SIZE` (4G), `DISABLE_ROOT_LOGIN=true`, `AUTO_REBOOT=true`.

> Docker-published ports bypass ufw. That is why only `caddy` publishes ports. Postgres, Valkey, Reverb and the app
> are never reachable from outside.

## 3. DNS

Create an `A` record (plus `AAAA` if the server has IPv6) for the app domain, e.g. `app.ecomaichat.com` → server IP.
Caddy gets the certificate on the first request once the stack runs; port 80 must be open for that.

With Cloudflare: start with **DNS only** (grey cloud) until the first certificate is issued, then you may turn the proxy
on with SSL mode **Full (strict)**. Websockets work through Cloudflare.

Websockets use the **same domain** (`wss://app.ecomaichat.com/app/<key>`), so there is no extra DNS record.

## 4. Cloudflare R2 (media + backups)

In the Cloudflare dashboard → R2:

1. Create bucket **`ecom-ai-chat-media`** (product images, logos, chat media). Connect a custom domain such as
   `media.ecomaichat.com` (or enable the r2.dev URL) and put it in `AWS_URL`.
2. Create bucket **`ecom-ai-chat-backups`**. Do **not** make it public. Add a lifecycle rule to delete objects older
   than ~35 days (the backup job also prunes after `BACKUP_REMOTE_RETENTION_DAYS`, default 30).
3. **Manage R2 API tokens** → create two tokens with *Object Read & Write*: one scoped to the media bucket
   (`AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY`) and one scoped to the backups bucket (`BACKUP_S3_*`).
4. The endpoint for both is `https://<account_id>.r2.cloudflarestorage.com`.

## 5. Mail

Any SMTP provider works (`MAIL_*` in the env file). Recommended: **Zoho ZeptoMail** (cheap, transactional only,
good deliverability; `smtp.zeptomail.com:587`, user `emailapikey`, password = the SMTP token) or **Amazon SES**
(`email-smtp.<region>.amazonaws.com:587`). Verify the sending domain and add the provider's SPF, DKIM and a DMARC
record in DNS before launch, or invitations and password resets will land in spam.

## 6. GitHub configuration

### Environment `production` → secrets

**Settings → Environments → New environment → `production`**. Add yourself as a *required reviewer* if you want to
approve every deploy.

| Secret | Required | Value |
|---|---|---|
| `VPS_HOST` | yes | Server IP or hostname |
| `VPS_USER` | yes | `deploy` |
| `VPS_PORT` | no | SSH port (default 22) |
| `VPS_SSH_KEY` | yes | Contents of the **private** key `ecom_deploy_key` |
| `VPS_KNOWN_HOSTS` | yes | Host key line(s) printed by the bootstrap (or `ssh-keyscan <server-ip>`; compare the fingerprint with the provider console) |
| `PROD_ENV_FILE` | yes | The whole production env file (see below) |
| `GHCR_PULL_USER` / `GHCR_PULL_TOKEN` | no | A GitHub user + classic PAT with only `read:packages`. With it the server stays logged in to GHCR, so `deploy.sh rollback` can pull older images without GitHub. |

### Repository variables (Settings → Secrets and variables → Actions → Variables)

| Variable | Example | Used for |
|---|---|---|
| `DEPLOY_ENABLED` | `true` | **Turns deploys on.** Until it is `true`, pushes to `main` run CI and push images but skip the VPS deploy. Set it last, after the secrets above. |
| `APP_DOMAIN` | `app.ecomaichat.com` | Link shown on the deployment |
| `APP_NAME` | `Ecom AI Chat` | Name baked into the browser bundle |
| `IMAGE_PLATFORMS` | `linux/amd64` | Target CPU architecture |
| `VPS_APP_DIR` | `/opt/ecom-ai-chat` | Install directory on the server |

### Writing `PROD_ENV_FILE`

1. Copy `deploy/env.prod.example` and replace every `__…__` placeholder:
   - `APP_KEY`: `echo "base64:$(openssl rand -base64 32)"`
   - passwords and Reverb secret: `openssl rand -hex 32`; `REVERB_APP_ID`: `openssl rand -hex 8`;
     `REVERB_APP_KEY`: `openssl rand -hex 16`
   - `META_WEBHOOK_VERIFY_TOKEN`: `openssl rand -hex 32`
2. Fill in R2, mail, Meta, Google and the AI provider keys (at least one of `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`,
   `GEMINI_API_KEY`, `XAI_API_KEY`).
3. Don't set `DB_*`, `REDIS_HOST/PORT/PASSWORD`, `APP_ENV`, `BROADCAST_CONNECTION` or `REVERB_SERVER_*`: the compose
   file derives them. `APP_URL`, `REVERB_HOST/PORT/SCHEME` default to `https://$DOMAIN` / `$DOMAIN:443`.
4. Paste the whole file into the secret. Every deploy writes it to `/opt/ecom-ai-chat/.env` (mode 600). To change a
   setting later, edit the secret and re-run the deploy (or edit `.env` on the server and run
   `scripts/deploy.sh deploy --tag <live sha>`; the next CI deploy overwrites it with the secret again).

> `POSTGRES_PASSWORD` is applied only when the database volume is **first** created. To rotate it later, run
> `ALTER ROLE ecom PASSWORD '…'` inside Postgres first, then update the secret.

## 7. First deploy

1. Push to `main` (or **Actions → Deploy → Run workflow**).
2. The workflow:
   1. **CI**: Pint, PHPStan, migrations + Pest against Postgres 17/pgvector and Valkey, TypeScript, lint, build.
   2. **Build**: the `app` and `ssr` images, pushed as `ghcr.io/<owner>/<repo>[-ssr]:<git sha>` and `:latest`.
   3. **Deploy** (environment `production`): uploads `docker-compose.prod.yml`, `Caddyfile`, the backup image
      sources, the Postgres init script and `scripts/*.sh`, writes `.env`, logs the server in to GHCR and runs
      `scripts/deploy.sh deploy --tag <sha> --image ghcr.io/<owner>/<repo>`.
3. `deploy.sh` on the server:
   1. checks files and required settings, takes a lock (no two deploys at once)
   2. pulls the images, builds the small backup image
   3. starts Postgres + Valkey and waits until they are healthy
   4. runs **`php artisan migrate --force`** in a one-off container. If it fails, nothing else changes and the live
      release keeps serving.
   5. rolling restart: `app` + `ssr` first (Caddy holds requests for up to 15 s while the app restarts, so visitors
      see no errors), then `horizon:terminate` (finishes running jobs) and `reverb:restart`, then everything else
   6. waits until every container is healthy, then checks `https://$DOMAIN/up` and a websocket handshake on
      `/app/<key>` through Caddy
   7. **if anything fails, it rolls back to the previous release automatically** and the job goes red
   8. removes old images (keeps the live and the previous one for fast rollback)
4. Create the first platform admin (once):

   ```bash
   ssh deploy@<server>
   cd /opt/ecom-ai-chat
   scripts/deploy.sh artisan app:create-admin you@yourdomain.com --name="Your Name"
   # prompts for a password (min 12 characters); running it for an existing user promotes that user
   ```

   Never run the demo seeder (`db:seed`) in production.

## 8. Meta, Google and TikTok settings

At developers.facebook.com → your app (replace `$DOMAIN`):

| Setting | Value |
|---|---|
| Webhook callback URL (Page, Instagram, WhatsApp) | `https://$DOMAIN/webhooks/meta` (per product also `…/webhooks/meta/page`, `/instagram`, `/whatsapp`) |
| Verify token | `META_WEBHOOK_VERIFY_TOKEN` |
| Subscriptions | Page: `messages`, `messaging_postbacks`, `message_echoes`, `feed`; Instagram: `messages`, `comments`; WhatsApp: `messages` |
| Valid OAuth redirect URIs | `https://$DOMAIN/channels/facebook/callback`, `https://$DOMAIN/channels/instagram/callback` |
| Data deletion callback | `https://$DOMAIN/meta/data-deletion` |
| Deauthorize callback | `https://$DOMAIN/meta/deauthorize` |
| JS SDK allowed domains | `$DOMAIN` |

- Google OAuth redirect URI: `https://$DOMAIN/auth/google/callback`.
- TikTok: redirect URI `https://$DOMAIN/tiktok/callback/` (with the trailing slash), webhook `https://$DOMAIN/webhooks/tiktok`.

Check the exact paths any time with `scripts/deploy.sh artisan route:list --path=webhooks`.

## 9. Realtime (Reverb)

Browsers connect to `wss://$DOMAIN/app/<REVERB_APP_KEY>`; Laravel publishes to `https://$DOMAIN/apps/<id>/events`.
Caddy routes both paths to the `reverb` container. Inside Docker, `$DOMAIN` resolves to Caddy, so the app's
broadcasts never leave the server. The browser gets host/port/key from the page props, so changing them needs no
rebuild.

Quick check from anywhere: open the inbox in two tabs, send a message, and it should appear in the other tab.
`scripts/deploy.sh logs reverb` shows connections.

## 10. Rollback

**Automatic:** a release that fails its health checks is rolled back by `deploy.sh` and the job goes red.

**From GitHub:** **Actions → Deploy → Run workflow**, set `image_tag` to an earlier git sha. CI and the build are
skipped, the images are checked in GHCR, and the normal deploy runs.

**On the server (fastest):**

```bash
ssh deploy@<server>
cd /opt/ecom-ai-chat
scripts/deploy.sh status                 # live + previous release, container health, history
scripts/deploy.sh rollback               # back to the previous release
scripts/deploy.sh rollback --tag <sha>   # any earlier release (must be pullable or still on the server)
```

> **Migrations are not rolled back.** Rollback swaps images only, so every migration must stay compatible with the
> previous release (expand → deploy → contract): add nullable columns/new tables first, drop or rename only in a later
> release. To undo a migration, ship a new forward migration.

## 11. Logs, Horizon, health

```bash
ssh deploy@<server>
cd /opt/ecom-ai-chat
scripts/deploy.sh status
scripts/deploy.sh logs                  # everything, follow
scripts/deploy.sh logs app horizon      # just these (Laravel logs are JSON on stderr)
scripts/deploy.sh artisan horizon:status
scripts/deploy.sh artisan queue:failed  # failed jobs; retry with: scripts/deploy.sh artisan queue:retry all
docker stats                            # CPU / memory per container
```

- **Horizon dashboard:** `https://$DOMAIN/horizon` (platform admins only). Shows queue throughput, wait times,
  failed jobs and retries.
- **Health endpoint:** `https://$DOMAIN/up` (200 when Laravel boots). Point an uptime monitor at it
  (UptimeRobot / Better Stack), plus a keyword check on the login page.
- Container logs rotate automatically (20 MB × 5 files per container).

## 12. Backups and restore

The `backup` container dumps the database every night at **03:30 Bangladesh time** (`BACKUP_CRON`, UTC), verifies the
archive, writes a sha256, uploads it to the backups R2 bucket, and deletes local copies older than 14 days and remote
copies older than 30 days.

```bash
cd /opt/ecom-ai-chat
scripts/backup.sh run        # take one now (do this before risky changes)
scripts/backup.sh list       # local + R2
scripts/backup.sh logs       # last runs
scripts/restore.sh ecom-20270115T213000Z.dump --yes
```

`restore.sh` first takes a safety backup of the current database, stops the app, Horizon, Reverb and the scheduler
(visitors see the "updating" page), replaces the database, runs any newer migrations and starts everything again.
If the file is not on the server it is downloaded from R2 first.

Practise a restore once before launch (e.g. on a throwaway VPS) so you know it works.

Valkey (queues/cache) is persisted with AOF on its volume but not backed up: queued jobs can be rebuilt and Meta
retries webhooks.

## 13. Local test of the production stack

```bash
docker build -f docker/Dockerfile -t ecom-ai-chat:local .
docker build -f docker/Dockerfile --target ssr -t ecom-ai-chat-ssr:local .
```

Then copy the bundle (as in `deploy.yml`) to a temp dir with an `.env` that sets `SITE_ADDRESS=http://ecom.localtest`,
`DOMAIN=ecom.localtest`, `HTTP_PORT=18080`, `HTTPS_PORT=18443`, `APP_FORCE_HTTPS=off`, `SESSION_SECURE_COOKIE=false`,
`REVERB_PORT=80`, `REVERB_SCHEME=http`, and a `.release.env` with `IMAGE=ecom-ai-chat` / `IMAGE_TAG=local`, and run
`SKIP_PULL=true scripts/deploy.sh deploy --tag local --image ecom-ai-chat`. Use
`curl -H 'Host: ecom.localtest' http://127.0.0.1:18080/up`.
