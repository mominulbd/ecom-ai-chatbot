# Ecom AI Chat: build status

Last updated: 2026-12-10, after the integration pass that merged the work of the 10 parallel build agents.

This page answers three questions honestly: what exists, how it was checked, and what does not work yet. Anything not
listed under "Verified" was only type-checked and unit-tested, not exercised end to end.

**Short version:** the whole L1 code base exists, builds, and runs. The production Docker stack starts healthy and
handles a signed Messenger webhook end to end. **Nothing has been tested against the real Meta Graph API, a real
OpenAI key, Cloudflare R2, Google OAuth or a real SMTP server.** Those need accounts and keys (see "Accounts and
secrets"). The first time they are connected, expect bugs in the Meta connect flows in particular.

---

## 1. L1 scope (product plan §2.3), row by row

Legend: **Built** = code exists and was exercised locally (section 2). **Built, unverified** = code exists, compiles
and has unit tests where noted, but needs a real external service to prove it. **Partial** / **Missing** = see notes.

| L1 row | Status | Where | Notes |
|---|---|---|---|
| Auth: email + password | Built | `apps/api/src/auth`, `apps/web/app/(auth)` | Sign-up, sign-in, `/me`, session cookie (`ecom.session_token`) verified. Email verification and password reset send through nodemailer (`EMAIL_TRANSPORT=smtp`); only the `log` transport was exercised. |
| Auth: Google | Built, unverified | `apps/api/src/auth/auth.ts` (`socialProviders`) | Needs `GOOGLE_CLIENT_ID/SECRET` and the redirect URI. |
| Workspace, invite teammates, Owner/Admin/Agent roles | Built | `modules/workspaces`, `modules/team`, `(auth)/invite/[id]` | Workspace create verified. Invitation emails unverified (SMTP). Better Auth's own `/api/auth/organization/*` routes are blocked (404) so roles are only changed through our API. Delete and leave workspace exist. |
| Channel connect: FB Page (FLB + BISU), FB comments | Built, unverified | `modules/channels/connect.service.ts`, `(app)/channels/connect/facebook` | Needs a Meta app, FLB `config_id` and a real Page. |
| Instagram (IG Login) | Built, unverified | `connect.service.ts`, `(app)/channels/connect/instagram` | Needs `INSTAGRAM_APP_ID/SECRET`. |
| WhatsApp Embedded Signup with Coexistence | Built, unverified | `connect.service.ts`, `channels/_components/whatsapp-signup-dialog.tsx`, `packages/channels/src/adapters/whatsapp.ts` | Needs Tech Provider access and `META_WA_ES_CONFIG_ID`. |
| WhatsApp message templates: create (live preview, variables + examples, buttons, media header sample), list + Meta sync, delete, status/quality webhooks, send from the inbox (also outside 24 h) | Built, unverified against Meta | `modules/whatsapp-templates`, `packages/channels/src/templates.ts`, `components/whatsapp-templates`, `components/inbox/send-template-dialog.tsx`, migrations `0004`/`0005` | Verified locally without Meta (section 2.2): validation, role checks, clean `CHANNEL_NEEDS_REAUTH` without a token, signed status/quality webhooks update the row, send stores the rendered message and the worker fails it cleanly without a token. **Nothing was sent to or created on real Meta.** Media header samples use Meta's Resumable Upload API (untested). |
| Webhook ingest with dedupe, queue, auto-resubscribe check | Built | `apps/ingest`, `apps/worker/src/processors/inbound.ts`, `channel-health.service.ts` | Signature check, verify handshake, dedupe and queueing verified. Resubscribe check unverified against Graph. |
| Basic channel status card | Built | `(app)/channels`, health sheet | A failed send flips the channel to `needs_reauth` (verified with a fake token). |
| Unified inbox: list + filters, thread, composer with 24 h countdown, take over / give back, echo auto-pause, notes, tags, assignment | Built | `modules/inbox`, `components/inbox` | Inbound message → conversation → realtime events verified. Echo auto-pause is covered by unit tests (`inbound-plan.test.ts`), not by a real echo. The page renders; the interactive UI was not clicked through in a browser. |
| Comments view: AI public reply + private reply opener, hide | Built | `modules/comments`, `(app)/comments`, worker `comment-replies.ts` | Post grouping (`GET /comments/posts`) and suggest endpoint verified. Posting/hiding on Facebook unverified. Hide is optimistic in the API and reverted by the worker if the Graph call fails. |
| AI agent: persona, catalog tools, Q&A knowledge + PDF upload, guardrails, price/stock verifier, AI disclosure, handoff with reason + summary | Built, unverified | `packages/ai`, `modules/ai-settings`, `modules/knowledge`, worker `ai-reply.ts` | 75 unit tests in `packages/ai` (verifier, escalation, gateway policy, language). **No real model call was made.** The no-key path is verified: the customer gets the polite fallback, the chat is handed to a human with reason `ai_unavailable`, and the handoff notice is sent. |
| Bangla voice-note transcription | Built, unverified | `packages/ai/src/transcribe.ts`, worker media/inbound | Needs an OpenAI key (default `AI_TRANSCRIBE_MODEL=openai:gpt-4o-mini-transcribe`). Bangla quality not evaluated. |
| Test Lab v1 | Built | `modules/test-lab`, `(app)/ai/test-lab` | Verified without a key: returns the fallback turn plus a Bangla system note saying `OPENAI_API_KEY` is not configured. |
| Catalog: products, variants, stock, images, CSV import | Built | `modules/catalog` (`csv-import.service.ts`, `media.service.ts`) | Product create/list/patch verified. Image upload and CSV import unverified (need R2). Product embeddings are generated by the worker when a key exists. |
| COD order: AI draft → confirm button → order; manual order; list with statuses; delivery zones | Built | `modules/orders`, `modules/delivery`, worker `domain/orders.ts`, `(app)/orders/*` | Order list and pages render. The confirm-button postback path is unit-tested, not run against Messenger. |
| Playbooks: welcome message, comment → public reply + private DM | Built, unverified | `modules/playbooks`, worker `playbook.ts` | Both are off by default for new workspaces. |
| Home: 4 KPI tiles | Built | `modules/home`, `(app)/home` | `/home/kpis` and `/home/setup` verified. |
| Bangla UI + English toggle, Noto Sans Bengali + Inter | Built | `apps/web/messages/{bn,en}` | String coverage was not audited. |
| Usage metering of AI replies (counting only) | Built | `packages/ai/src/usage.ts`, worker `usage-rollup.ts`, `modules/usage` | `/usage` verified (counts AI replies and messages). |
| Admin console minimum: tenants list + detail, impersonation with audit, channel health, webhook/delivery failures, AI cost per tenant, feature flags | Built | `modules/admin`, `app/(admin)/admin/*` | All admin pages render for the seeded super-admin; overview, tenants, AI cost, webhook and delivery failures APIs verified. Impersonation was type-checked only. |
| Privacy, terms, data-deletion callback + page, deauthorize callback | Built | `(public)/privacy`, `terms`, `data-deletion`, `modules/meta-callbacks` | Pages render. The legal text must be reviewed by the founder (legal name must match the Business Portfolio). Callbacks are unverified against Meta's signed requests. |
| Video tutorials: 5–6 Bangla videos on a list page | Partial | `modules/tutorials`, `(app)/tutorials` | Page and data work. **The seeded video URLs are placeholders** (`youtube.com/embed/placeholder-*`); replace them once the videos are recorded. |

Out of L1 and not built (as planned): 2FA, custom roles, Human Agent 7-day tag action, Steadfast, billing, saved
views, bulk actions, comment rule templates, URL crawl, knowledge versioning, saved Test Lab cases, analytics module.

---

## 2. What was verified, and how

All on 2026-12-10, macOS, Node 24, Docker (OrbStack).

### 2.1 Static checks

| Check | Command | Result |
|---|---|---|
| Typecheck | `pnpm typecheck` | 14/14 packages pass |
| Lint | `pnpm lint` | 14/14 pass. Lint is `tsc --noEmit` per package; **no ESLint is configured.** |
| Unit tests | `pnpm test` | **266 tests pass**: shared 7, channels 19, ingest 4, db 1, ai 75, worker 55, api 105 |
| Build | `pnpm build --force` | 9/9 pass, including the Next.js standalone build |
| Workflows | `actionlint` (Docker) on `.github/workflows/{ci,deploy}.yml` | no findings (includes shellcheck of `run:` steps) |
| Scripts | `bash -n` and `shellcheck -S warning` on `scripts/*.sh` | no findings |
| Caddyfile | `caddy validate` | valid |

### 2.2 Local dev stack (`docker compose up -d`, apps run from `dist/`)

Postgres, Valkey, Centrifugo, Mailpit and MinIO came up healthy; `pnpm db:migrate` (including
`0003_product_embeddings`) and `pnpm db:seed` succeeded. Then, with API, ingest, worker (all roles) and web running:

- `GET /api/v1/health`, ingest `/healthz`, worker `/health`, web `/api/health`: all OK.
- Sign-up, sign-in and `/me` through `/api/auth`; workspace created; product created, listed and patched (a partial
  PATCH keeps other fields unchanged).
- Test Lab without `OPENAI_API_KEY`: HTTP 201 with fallback reply, handoff turn and a system note naming the missing key.
- Signed Messenger webhook to ingest: verify handshake echoes the challenge; bad signature returns 401; good signature
  returns 200 in about 40 ms; the worker creates the contact, conversation and inbound message.
- AI path without a key: conversation handed to a human (`ai_unavailable`), handoff notice queued and sent to Meta,
  which rejected the fake token, so the channel was marked `needs_reauth`. This is the expected behaviour.
- `GET /comments/posts` groups comments by post; `POST /comments/:id/suggest` returns `503 AI_UNAVAILABLE`.
- `/api/auth/organization/*` returns 404.
- All merchant pages (home, inbox, products, orders, comments, customers, channels, team, settings, AI pages,
  tutorials, delivery zones, onboarding) return 200 for a signed-in user. All admin pages return 200 for the
  super-admin and 404 for a merchant.
- Admin APIs (overview, tenants, AI cost, webhook and delivery failures) and home KPIs/usage return data.

WhatsApp templates (2026-12-11, migrations `0004_whatsapp_templates` + `0005_whatsapp_templates_rls` applied;
RLS enabled and forced with the `tenant_isolation` policy; no Meta credentials):

- `POST /whatsapp/templates` with a bad name and out-of-order variables: 422 with field codes `name_format` and
  `variables_not_sequential`. A valid body on the seeded WhatsApp connection (no token): 409 `CHANNEL_NEEDS_REAUTH`.
  Sync on a Messenger connection: 412 `not_whatsapp`. Delete with a bad id: 422; unknown id: 404. Agent role:
  list 200, create 403.
- Signed `message_template_status_update` (APPROVED) to ingest: 200, worker set the inserted row to `APPROVED` and
  published `whatsapp_template.updated`. A `message_template_quality_update` set quality to `YELLOW`. A status event
  older than the last one was ignored. A later REJECTED event stored `INVALID_FORMAT`. A duplicate post was deduped.
- `POST /conversations/:id/template-messages` as an agent: missing variable gives 422 `parameters.body: count_mismatch`;
  a valid send stores a `template` message with the rendered text, and the worker fails it with
  `CHANNEL_NEEDS_REAUTH` (no token). Template pages and the inbox return 200; the dialog and form were not clicked
  through in a browser.

### 2.3 Production images and production compose

- `docker build` of all four images succeeded: `api` 707 MB, `ingest` 686 MB, `worker` 716 MB, `web` 215 MB. Each
  backend image resolves its workspace packages and exits with a clear `EnvValidationError` when unconfigured.
- `docker compose -f deploy/docker-compose.prod.yml config` validates with `deploy/env.prod.example` plus a
  `.release.env`, and fails with a clear message when a required secret (for example `APP_DB_PASSWORD`) is missing.
- **The full production stack was run locally** from those images (separate project name, Caddy on ports
  58080/58443, `DOMAIN=localhost`, Postgres init script copied in as the deploy workflow does):
  - all 9 services healthy (caddy, web, api, ingest, worker-core, worker-ai, centrifugo, postgres, redis)
  - `migrate` one-shot applied all migrations and granted the runtime role `ecom_app` (not superuser, no RLS bypass)
  - `scripts/deploy.sh seed` command (`migrate` service + `seed.js`) created the super-admin; admin login and
    `/admin/overview` worked
  - through Caddy over HTTPS: HTTP→HTTPS redirect, health checks, sign-up, `/me`, workspace and product create,
    authenticated web pages, webhook verify handshake, 401 on bad signature, and a signed webhook processed into a
    conversation under RLS
- **Not run:** the GitHub Actions deploy workflow itself, `scripts/vps-bootstrap.sh` on a real server, Let's Encrypt
  issuance, backups (`backup-postgres.sh`) and the automatic rollback path.

### 2.4 Bugs found and fixed during integration

| Bug | Effect | Fix |
|---|---|---|
| Drizzle installs identity serializers for timestamp types in postgres-js, so a raw `Date` inside a `sql` template was sent as `"Thu Dec 10 2026 … GMT+0600"` | **Every inbound webhook failed in the worker** (`touchConnection`); admin overview, AI cost, home KPIs and order cursor paging were also affected | `createDb` now installs ISO-8601 serializers (`packages/db/src/client.ts`, with a test) |
| Web proxy looked for cookie prefix `better-auth`, API uses `ecom` | Redirect loop `/login` ↔ `/home` after sign-in; nobody could use the app | Default prefix `ecom` everywhere (`proxy.ts`, `lib/env.ts`, compose, env examples, `WEB.md`) |
| Outbound gate dropped the AI handoff notice because the thread was already in human mode | Customer never got "a team member will reply" | Handoff notice written in the same transaction as the handoff is allowed through (`processors/outbound.ts`) |
| Comment suggest returned the canned outage text as a suggestion | Agents could post "Sorry, I'm having trouble…" publicly | Engine throws `LlmUnavailableError`; API returns `503 AI_UNAVAILABLE` |
| BullMQ 6 rejects custom job ids containing `:` | Some enqueues would throw | `-` separators and shared `JOB_IDS` / `aiReplyJobOptions` in `@ecom/contracts` |
| API hid comments optimistically, so the worker skipped the Graph call | Comment never hidden on Facebook | Worker forces the call and reverts on failure |
| Zod 4 `.partial()` keeps defaults | PATCH requests reset unrelated fields to defaults | Default-free PATCH schemas in contracts |

---

## 3. Not done, stubbed or known weak

Must fix before pilots use it:

1. **No end-to-end test with real Meta, OpenAI, R2, Google or SMTP.** Plan a full day for the first real connection.
   Most likely to break: FLB/BISU token exchange, IG Login, WhatsApp Embedded Signup + Coexistence, webhook
   subscription fields, comment private replies.
2. **WhatsApp templates are untested against real Meta.** Create, sync, delete, send and the Resumable Upload for
   media header samples need a real WABA token; record the App Review screencast only after a real create + approve +
   send round trip. Authentication (OTP) templates cannot be created here (synced ones can be sent).
3. **Tutorial video URLs are placeholders.**
4. **AI quality is unmeasured.** No golden eval set, no Bangla quality check, no latency numbers (target < 30 s).
5. **No browser click-through of the UI.** Pages render server-side; client interactions (composer, realtime updates,
   connect dialogs, impersonation banner) were only type-checked.
6. **Legal pages** need the founder's legal review and the exact portfolio legal name.

Known gaps (acceptable for L1, fix later):

- No ESLint; "lint" is typecheck only. No Playwright/e2e tests; no API integration tests against a real database in CI
  beyond migrations.
- No error tracking (Sentry not wired) and no uptime alerting.
- Deleted workspaces are soft-deleted only: no retention/purge job, and their Meta webhook subscriptions are not
  removed.
- Knowledge search in the API embeds queries itself (`knowledge.embedder.ts`) instead of going through `@ecom/ai`.
- Admin "resubscribe" uses a local helper (`modules/admin/meta-subscribe.ts`) rather than `@ecom/channels`.
- Worker order confirmation and the API `OrdersService` implement the same rules (stock deducted on draft →
  confirmed) in two places.
- Usage counters are written by three helpers with the same semantics, not one shared function.
- Not built (optional in L1 design): saved replies, an agent-typing endpoint, a `CHANNEL_TEMPLATE_REQUIRED` error code
  (the WhatsApp composer offers "Send template" instead),
  contact-level tags (tags live on conversations).
- Centrifugo runs as a single node with the memory engine (fine for one VPS; switch to the Redis engine to scale out).
- `S3_PUBLIC_URL` must point at a public bucket domain or images and logos will not display.
- Images are large (≈700 MB per backend image) because each carries full production `node_modules`.
- A local, git-ignored `.env` was created for the smoke test (local-only secrets, alternate ports 55432/56379/51025/58025).

---

## 4. Accounts and secrets needed

| Service | What to get | Env / GitHub setting |
|---|---|---|
| VPS | Ubuntu 24.04, 4 vCPU / 8 GB / 80 GB, Singapore or Mumbai | `VPS_HOST`, `VPS_USER=deploy`, `VPS_SSH_KEY`, `VPS_KNOWN_HOSTS` (GitHub environment `production`) |
| Domain + DNS | `A` record for the app domain | `DOMAIN`, `ACME_EMAIL`, repo variable `APP_DOMAIN` |
| Meta app (Business type, in the verified portfolio) | App ID/secret, FLB configuration, WhatsApp Embedded Signup configuration, Instagram app id/secret, webhook verify token | `META_APP_ID`, `META_APP_SECRET`, `META_WEBHOOK_VERIFY_TOKEN`, `META_FLB_CONFIG_ID`, `META_WA_ES_CONFIG_ID`, `INSTAGRAM_APP_ID`, `INSTAGRAM_APP_SECRET`; repo variables `NEXT_PUBLIC_META_APP_ID`, `NEXT_PUBLIC_META_FLB_CONFIG_ID`, `NEXT_PUBLIC_META_WA_ES_CONFIG_ID` |
| OpenAI (zero-retention) | API key; optional Anthropic / Google keys as fallbacks | `OPENAI_API_KEY` (+ `ANTHROPIC_API_KEY`, `GOOGLE_GENERATIVE_AI_API_KEY`), `AI_MODEL_*` |
| Cloudflare R2 | Bucket, access key, public domain | `S3_ENDPOINT`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_PUBLIC_URL` |
| Google Cloud (optional) | OAuth client, redirect `https://$DOMAIN/api/auth/callback/google` | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, repo variable `NEXT_PUBLIC_GOOGLE_AUTH_ENABLED` |
| SMTP (transactional email) | SMTP URL on the business domain | `EMAIL_TRANSPORT=smtp`, `SMTP_URL`, `EMAIL_FROM` |
| Generated secrets | `openssl rand -hex 32` / `openssl rand -base64 32` | `POSTGRES_PASSWORD`, `APP_DB_PASSWORD`, `REDIS_PASSWORD`, `BETTER_AUTH_SECRET`, `CENTRIFUGO_API_KEY`, `CENTRIFUGO_TOKEN_HMAC_SECRET`, `APP_ENCRYPTION_KEY` (base64, 32 bytes) |
| Super-admin | Email + strong password | `SEED_SUPERADMIN_EMAIL`, `SEED_SUPERADMIN_PASSWORD` |
| Backups (recommended) | Second R2/S3 bucket | `BACKUP_S3_*` |

The full production `.env` goes into the GitHub secret `PROD_ENV_FILE` (template: `deploy/env.prod.example`).

---

## 5. VPS deploy steps (exact)

Full reference: `docs/deploy.md`.

1. **Server:** create an Ubuntu 24.04 VPS. On your laptop:
   ```bash
   ssh-keygen -t ed25519 -N "" -C "github-actions-deploy" -f ./ecom_deploy_key
   scp scripts/vps-bootstrap.sh root@<server-ip>:/root/
   ssh root@<server-ip> "DEPLOY_SSH_PUBKEY='$(cat ecom_deploy_key.pub)' bash /root/vps-bootstrap.sh"
   ```
   The script installs Docker, creates the `deploy` user, hardens SSH, enables ufw/fail2ban/swap and prints the
   values for the GitHub secrets.
2. **DNS:** point the app domain's `A` record at the server. Keep Cloudflare on "DNS only" until the first
   certificate is issued.
3. **GitHub → Settings → Environments → `production`:** add `VPS_HOST`, `VPS_USER` (`deploy`), `VPS_SSH_KEY`
   (private key), `VPS_KNOWN_HOSTS`, and `PROD_ENV_FILE` (copy `deploy/env.prod.example`, replace every
   `__generate_*__` value, fill in Meta, OpenAI, R2, SMTP and `DOMAIN`; keep `AUTH_COOKIE_PREFIX=ecom`). Optional:
   `GHCR_PULL_USER` + `GHCR_PULL_TOKEN` (PAT with `read:packages`) so manual rollbacks can pull.
4. **GitHub → Actions → Variables:** `APP_DOMAIN`, `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_META_APP_ID`,
   `NEXT_PUBLIC_META_FLB_CONFIG_ID`, `NEXT_PUBLIC_META_WA_ES_CONFIG_ID`, `NEXT_PUBLIC_GOOGLE_AUTH_ENABLED`.
5. **Deploy:** push to `main` (or Actions → Deploy → Run workflow). The workflow runs CI, builds and pushes
   `ghcr.io/<owner>/<repo>-{web,api,ingest,worker}:<sha>`, copies the compose bundle (including
   `postgres/initdb/10-create-app-role.sh`) to `/opt/ecom-ai-chat`, writes `.env`, and runs
   `scripts/deploy.sh deploy`. That script pulls, runs migrations, rolls out, health-checks through Caddy and rolls back
   automatically on failure.
6. **Seed once:** `ssh deploy@<server> /opt/ecom-ai-chat/scripts/deploy.sh seed`, then sign in at
   `https://<domain>/login` with the super-admin and change the password.
7. **Meta app settings:** webhook `https://<domain>/webhooks/meta` with `META_WEBHOOK_VERIFY_TOKEN`; OAuth redirects
   `https://<domain>/channels/connect/facebook` and `/channels/connect/instagram`; data deletion
   `https://<domain>/api/v1/meta/data-deletion`; deauthorize `https://<domain>/api/v1/meta/deauthorize`; add the
   domain to the JS SDK allowed domains.
8. **Check:** `https://<domain>/api/v1/health` returns `ok`; connect the founder's own Page first (Day-1 Meta test,
   plan §2.5), send a message from a second account, and confirm it appears in the inbox with an AI reply.

Rollback: `ssh deploy@<server> /opt/ecom-ai-chat/scripts/deploy.sh rollback` (previous release) or run the Deploy
workflow with `image_tag=<old sha>`.
