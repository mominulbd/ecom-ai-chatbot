# 10 — Platform Architecture (Smart AI Chat)

> Status: **Proposal / research** (not implemented) · Date: 2026-12-10
> Scope: the multi-tenant SaaS platform: stack, tenancy, data model, ingestion, real-time, automation engine, auth, billing, security, infra, APIs.
> Out of scope (separate docs): AI/RAG internals and Meta Graph/Messenger/IG/WhatsApp API specifics. This doc defines the **seams** those layers plug into.

---

## 0. TL;DR — Recommended stack in one table

| Concern | Recommendation (MVP → scale) | Main alternative |
|---|---|---|
| Language | **TypeScript end-to-end** (pnpm + Turborepo monorepo) | Laravel (PHP) if the team is PHP-native |
| Web app | **Next.js (App Router)** dashboard + marketing; talks to the API only | Vite SPA + separate marketing site |
| API / workers | **NestJS (Fastify adapter)** as a **modular monolith**, deployed as several process roles (`api`, `ingest`, `worker-*`, `scheduler`) from one codebase | Hono/Fastify (lighter, less structure); Go for hot-path ingest later |
| DB | **PostgreSQL 17/18** (single primary + read replica), `tenant_id` + **RLS**, time-partitioned hot tables via `pg_partman` | Citus when one primary is no longer enough |
| ORM / migrations | **Drizzle ORM** (SQL-first, easy `SET LOCAL` in transactions, explicit partitions/policies in SQL migrations) | Prisma 7 (its new TS engine narrowed the performance gap) |
| Cache / queues | **Valkey/Redis 7+** with **BullMQ** (Pro for per-group concurrency/rate limits) | SQS + Lambda; Temporal for workflows |
| Durable automations | **Postgres-backed flow interpreter** (run state in DB) + BullMQ delayed jobs + sweeper; keep an engine interface so you can move to **Temporal/Restate** later | Temporal from day 1 (more ops, steeper learning curve) |
| Real-time | **Centrifugo** (self-hosted Go server, Redis/NATS broker, presence, history/recovery) | Socket.io + Redis adapter (simplest); Ably/Pusher (managed, per-message cost) |
| Search | Postgres FTS + `pg_trgm` → Meilisearch/OpenSearch later | — |
| Analytics | Postgres rollup tables → **ClickHouse** (events) at scale | TimescaleDB |
| Object storage | **S3** or **Cloudflare R2** (re-host Meta media: CDN URLs expire) | — |
| Auth | **Better Auth** (self-hosted; email+pw, Google, TOTP 2FA, passkeys, organizations) with server-side sessions | Clerk/WorkOS (managed; cost per MAU, vendor lock-in) |
| Billing | Internal **entitlements + metering** layer; **Paddle** (MoR, international) + **bKash Tokenized (agreement)** + **SSLCommerz** (BD) | Stripe if you have a supported legal entity (US/UK/SG) |
| Infra | **AWS ap-southeast-1 (Singapore)**: ECS on Graviton, RDS Postgres, ElastiCache, KMS, S3, with **Cloudflare** in front | DigitalOcean (cheaper, managed PG, no KMS); Hetzner (cheapest, self-managed DB) |
| Observability | OpenTelemetry → Grafana Cloud (or self-hosted LGTM) + Sentry | Datadog (expensive) |

Design principle: **one deployable codebase, many process roles, two stateful dependencies (Postgres + Redis)**. Split into separate services only where load or failure isolation requires it (ingest first, then outbound-send, then AI).

---

## 1. Stack options and the recommendation

### 1.1 Options compared

| Option | Pros | Cons | Verdict |
|---|---|---|---|
| **A. Next.js + NestJS (TS) + Postgres + Redis/BullMQ** | One language; shared zod types/DTOs between UI, API and workers; huge hiring pool; NestJS gives DI, modules, guards (RBAC), interceptors, OpenAPI; BullMQ is the de-facto Node queue ([Encore](https://encore.dev/articles/bullmq-alternatives), [CoderCops](https://blog.codercops.com/blog/background-jobs-bullmq-inngest-temporal-2026)) | Node is single-threaded, so CPU-heavy work (media transcoding, large CSV imports) goes to worker processes; NestJS has some boilerplate | **Recommended** |
| B. Laravel (+ Horizon, Reverb, Cashier, Octane) | Fastest CRUD/admin velocity; batteries included (queues, broadcasting, billing); many BD developers know it; local bKash/SSLCommerz packages are mostly PHP | Two languages (PHP + a React/Vue UI); Cashier covers Stripe/Paddle only; per-request bootstrap cost without Octane; fewer typed contracts shared with the frontend | Good choice **only if** the team is PHP-first |
| C. Go microservices (+ Next.js) | Excellent throughput and memory use for ingest, send and WebSocket gateways; single static binaries | Slower product iteration; two languages; microservices too early add ops and distributed-transaction pain | Use Go **selectively** later (ingest gateway; Centrifugo is already Go) |
| D. Serverless (Vercel + Inngest/Trigger.dev + Neon/Supabase) | Near-zero ops; durable steps out of the box | Per-invocation cost grows quickly at millions of messages/day; cold starts on webhook acks; vendor coupling of the core message path | Fine for prototypes, not for the message hot path |

### 1.2 Why a modular monolith

A small team gets most of the benefit of services from **module boundaries inside one repo**, deployed as separate **process roles**:

```
apps/
  web/            Next.js dashboard (RSC + client components), calls API
  api/            NestJS HTTP API (dashboard + public API v1)
  ingest/         Fastify app: Meta webhooks, payment webhooks (tiny, isolated)
  worker/         NestJS standalone app; role chosen by env: inbound | outbound | automation | ai | billing | webhooks-out
  scheduler/      Sweepers, cron (partition maintenance, usage rollups, dunning)
packages/
  db/             Drizzle schema, SQL migrations, RLS helpers, tenant-scoped tx
  contracts/      zod schemas → OpenAPI + typed clients + event payloads
  channels/       Meta adapters (Messenger / IG / WA / comments) behind one ChannelAdapter interface
  flow-engine/    Automation graph types, interpreter, node executors
  billing/        Entitlements, meters, provider adapters (paddle|stripe|bkash|sslcommerz)
  authz/          Permission catalog, role → permission maps, policy checks
  crypto/         Envelope encryption (KMS), token vault
  observability/  OTel setup, logger (pino) with tenant/trace context
```

Rules: modules talk via **in-process interfaces or domain events (transactional outbox)**, never by reaching into another module's tables. That keeps a later split cheap.

### 1.3 Scale sanity check ("millions of messages/day")

- 5M messages/day ≈ **58 msg/s average**, ~**600/s** at a 10× peak. With webhook fan-out (deliveries, reads, echoes) that is roughly 3–5× more **events**: ~2–3k events/s at peak.
- One well-sized Postgres primary (e.g., 8 vCPU/32 GB, NVMe/gp3 with provisioned IOPS) handles this with **batched inserts**, partitioning and lean indexes. The Node ingest tier scales horizontally behind a load balancer.
- Storage: ~1–2 KB per message row plus indexes means **5–10 GB/day** at 5M/day. Monthly partitions plus archiving cold partitions to S3 (Parquet) after 6–12 months keeps the hot set small.
- Escape hatches, in order: read replicas for inbox/analytics reads → ClickHouse for analytics events → move `webhook_events` to S3 + Redis Streams → **Citus** (distribute by `workspace_id`) or shard by tenant cohort.

---

## 2. Multi-tenancy

### 2.1 Tenant model

```
Organization (billing entity, owns subscription, legal/GDPR controller relationship)
  └── Workspace (a brand/business; owns channels, contacts, inbox, flows, catalog)  ← primary tenant key
        └── Members (user ↔ workspace with role), Teams (groups of members for routing/visibility)
User (global identity; may belong to many orgs/workspaces, e.g. agencies)
```

- **`workspace_id` is the tenant key** on every tenant-owned row. Org-level tables (subscriptions, invoices, org members) carry `organization_id`.
- One org can have several workspaces (agency or multi-brand). Plans set the workspace count limit.
- Users are global, so one login works across tenants. Authorization is always evaluated as **(user, workspace)**.

### 2.2 Shared DB + `workspace_id` + RLS (recommended) vs schema-per-tenant

| | Shared tables + tenant_id + **RLS** | Schema-per-tenant | DB-per-tenant |
|---|---|---|---|
| Ops at 10k+ tenants | Single migration run | 10k schemas × migrations; catalog bloat | Infeasible for SMB SaaS |
| Isolation | Logical; RLS is a DB-enforced backstop | Stronger, but connection `search_path` mistakes still leak | Strongest |
| Cross-tenant analytics/admin | Easy | Hard | Hard |
| Noisy neighbour | Needs per-tenant quotas | Same | Isolated |
| Fit | **SMB/mid-market SaaS (this product)** | Few large tenants | Enterprise / data residency |

**Recommendation:** pool model with RLS on every tenant table, plus a later "silo" option (a dedicated DB) for enterprise tenants through a tenant→DB routing table. AWS guidance: enable RLS on *all* tenant tables, use `FORCE ROW LEVEL SECURITY` so the table owner can't bypass it, and remember that session variables and pgBouncer interact ([AWS Prescriptive Guidance](https://docs.aws.amazon.com/prescriptive-guidance/latest/saas-multitenant-managed-postgresql/rls.html), [AWS blog](https://aws.amazon.com/blogs/database/multi-tenant-data-isolation-with-postgresql-row-level-security)). Treat RLS as the **safety net**: application code still filters explicitly by tenant ([ClickHouse](https://clickhouse.com/resources/engineering/multi-tenant-saas-postgres-architecture), [Encore](https://encore.dev/articles/postgres-row-level-security-multi-tenant)).

Implementation details:

```sql
-- roles
CREATE ROLE app_rw NOLOGIN;              -- runtime role: subject to RLS
CREATE ROLE app_migrator BYPASSRLS ...;  -- migrations only
CREATE ROLE app_admin BYPASSRLS ...;     -- internal back-office, audited, separate pool

ALTER TABLE conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE conversations FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON conversations
  USING (workspace_id = current_setting('app.workspace_id', true)::uuid)
  WITH CHECK (workspace_id = current_setting('app.workspace_id', true)::uuid);
```

```ts
// packages/db: every tenant query runs inside this helper
await db.transaction(async (tx) => {
  await tx.execute(sql`select set_config('app.workspace_id', ${wsId}, true)`); // true = transaction-local (SET LOCAL)
  return fn(tx);
});
```

- Use **transaction-local** settings (`set_config(..., true)`) so it is safe behind **PgBouncer/RDS Proxy in transaction mode**. Never use session-level `SET`.
- Workers set the tenant context from the job payload (`workspaceId` is mandatory in every job schema).
- Lead every composite index with `workspace_id` so the RLS predicate is index-friendly.
- CI test: a "tenant leak" suite runs every repository method with tenant A's context and asserts that zero tenant-B rows come back. A lint rule rejects raw `db.` usage outside the helper.
- Noisy-neighbour protection: per-workspace rate limits (API, sends, AI tokens), per-workspace BullMQ group concurrency, and query timeouts (`statement_timeout` per role).

### 2.3 Per-tenant secret encryption (Meta page tokens, WA system-user tokens, payment API keys, customer webhook secrets)

**Envelope encryption:**

1. A **KEK** lives in a KMS: AWS KMS (≈$1/key/month plus per-request fees), or **OpenBao/Vault Transit** when off AWS.
2. Each **organization gets a DEK** (AES-256), stored only as KMS-encrypted ciphertext in `tenant_keys`.
3. Secrets are encrypted with **AES-256-GCM** under the DEK, with AAD = `workspace_id|channel_account_id|purpose` so ciphertext can't be swapped between rows. The record stores `{ciphertext, iv, tag, dek_id, key_version}`.
4. Decrypted DEKs are cached **in process memory only** (5–15 min TTL, never in Redis). KMS calls happen per cache miss, not per message.
5. **Rotation:** rotate the KEK in KMS (automatic yearly). DEK rotation re-encrypts lazily on read/write, with a background job for the rest.
6. **Crypto-shredding:** deleting an org's DEK makes residual backups of its secrets unreadable, which helps GDPR erasure.

Never log tokens. Redact them in pino serializers and in OTel attribute processors. Restrict who can decrypt: only the `outbound` and `channels` modules call `TokenVault.get()`.

---

## 3. Core database schema

Conventions:
- IDs: **UUIDv7** (time-ordered, index-friendly; native `uuidv7()` in Postgres 18, app-generated otherwise).
- Every tenant table has `workspace_id uuid not null` (FK) and `created_at`/`updated_at`. Soft delete (`deleted_at`) only where users expect "undo" (contacts, flows, products).
- Money is stored as `amount_minor bigint` + `currency char(3)`. Never floats.
- External IDs (PSID, IGSID, wa_id, Meta message `mid`, comment id) are stored as `text` with unique constraints scoped to the channel account.
- `jsonb` is used for channel-specific payload details and flow definitions. Columns that are queried often get promoted to real columns.

### 3.1 ERD — tenancy, identity, access

```mermaid
erDiagram
  ORGANIZATIONS ||--o{ WORKSPACES : owns
  ORGANIZATIONS ||--o{ ORG_MEMBERS : has
  USERS ||--o{ ORG_MEMBERS : joins
  USERS ||--o{ WORKSPACE_MEMBERS : joins
  WORKSPACES ||--o{ WORKSPACE_MEMBERS : has
  ROLES ||--o{ WORKSPACE_MEMBERS : grants
  ROLES ||--o{ ROLE_PERMISSIONS : includes
  PERMISSIONS ||--o{ ROLE_PERMISSIONS : in
  WORKSPACES ||--o{ ROLES : "custom roles"
  WORKSPACES ||--o{ TEAMS : has
  TEAMS ||--o{ TEAM_MEMBERS : has
  USERS ||--o{ TEAM_MEMBERS : in
  USERS ||--o{ SESSIONS : has
  USERS ||--o{ AUTH_ACCOUNTS : "password/google"
  USERS ||--o{ MFA_FACTORS : has
  WORKSPACES ||--o{ API_KEYS : issues
  WORKSPACES ||--o{ AUDIT_LOGS : records
  ORGANIZATIONS ||--o{ TENANT_KEYS : "DEKs"

  ORGANIZATIONS { uuid id PK
    text name
    text billing_country
    text status }
  WORKSPACES { uuid id PK
    uuid organization_id FK
    text name
    text timezone
    text default_locale }
  USERS { uuid id PK
    citext email UK
    bool email_verified
    text name }
  WORKSPACE_MEMBERS { uuid workspace_id PK
    uuid user_id PK
    uuid role_id FK
    text status
    text availability }
  ROLES { uuid id PK
    uuid workspace_id "null = system role"
    text key
    bool is_system }
  PERMISSIONS { text key PK
    text description }
  API_KEYS { uuid id PK
    uuid workspace_id FK
    text prefix
    bytea secret_hash
    text_arr scopes
    timestamptz last_used_at }
  AUDIT_LOGS { uuid id PK
    uuid workspace_id
    uuid actor_id
    text actor_type
    text action
    text target_type
    uuid target_id
    jsonb diff
    inet ip
    timestamptz created_at }
```

### 3.2 ERD — channels, inbox, CRM

```mermaid
erDiagram
  WORKSPACES ||--o{ CHANNEL_ACCOUNTS : connects
  CHANNEL_ACCOUNTS ||--o{ CHANNEL_CREDENTIALS : "encrypted tokens"
  WORKSPACES ||--o{ CONTACTS : has
  CONTACTS ||--o{ CONTACT_IDENTITIES : "per-channel ids"
  CHANNEL_ACCOUNTS ||--o{ CONTACT_IDENTITIES : scopes
  CONTACT_IDENTITIES ||--|| CONTACT_CHANNEL_STATE : "24h window, opt-in"
  CONTACTS ||--o{ CONVERSATIONS : participates
  CHANNEL_ACCOUNTS ||--o{ CONVERSATIONS : on
  CONVERSATIONS ||--o{ MESSAGES : contains
  MESSAGES ||--o{ MESSAGE_ATTACHMENTS : has
  CONVERSATIONS ||--o{ CONVERSATION_ASSIGNMENTS : history
  CONVERSATIONS ||--o{ NOTES : internal
  CONVERSATIONS }o--o{ TAGS : tagged
  CONTACTS }o--o{ TAGS : tagged
  CHANNEL_ACCOUNTS ||--o{ POSTS : publishes
  POSTS ||--o{ COMMENTS : receives
  COMMENTS ||--o{ COMMENTS : replies
  CONTACTS ||--o{ COMMENTS : authors
  WORKSPACES ||--o{ CUSTOM_FIELDS : defines
  CONTACTS ||--o{ LEADS : "is lead in"
  PIPELINES ||--o{ PIPELINE_STAGES : has
  PIPELINE_STAGES ||--o{ LEADS : holds
  WORKSPACES ||--o{ WEBHOOK_EVENTS : "raw inbound"

  CHANNEL_ACCOUNTS { uuid id PK
    uuid workspace_id FK
    text provider "messenger|instagram|whatsapp|fb_comments"
    text external_id "page_id / ig_user_id / phone_number_id"
    text status "active|needs_reauth|disconnected"
    jsonb settings }
  CONTACTS { uuid id PK
    uuid workspace_id FK
    text display_name
    citext email
    text phone_e164
    jsonb custom_fields
    text lifecycle_stage
    timestamptz last_seen_at }
  CONTACT_IDENTITIES { uuid id PK
    uuid workspace_id
    uuid contact_id FK
    uuid channel_account_id FK
    text external_user_id "PSID/IGSID/wa_id"
    jsonb profile }
  CONTACT_CHANNEL_STATE { uuid contact_identity_id PK
    timestamptz last_inbound_at
    timestamptz window_expires_at
    text opt_in_status
    timestamptz human_agent_tag_until }
  CONVERSATIONS { uuid id PK
    uuid workspace_id
    uuid contact_id
    uuid channel_account_id
    text status "open|pending|snoozed|closed"
    uuid assignee_user_id
    uuid team_id
    text handled_by "ai|human"
    timestamptz last_message_at
    int unread_count
    text priority }
  MESSAGES { uuid id PK
    timestamptz created_at PK "partition key"
    uuid workspace_id
    uuid conversation_id
    text direction "in|out"
    text sender_type "contact|user|ai|automation|system"
    text external_id "Meta mid"
    text type "text|image|template|..."
    text body
    jsonb payload
    text status "queued|sent|delivered|read|failed"
    uuid outbound_job_id }
  COMMENTS { uuid id PK
    uuid workspace_id
    uuid post_id
    uuid parent_id
    text external_id UK
    uuid contact_id
    text body
    text moderation_status
    bool private_replied }
  LEADS { uuid id PK
    uuid workspace_id
    uuid contact_id
    uuid stage_id
    bigint value_minor
    uuid owner_user_id }
```

### 3.3 ERD — automation, knowledge, commerce, billing

```mermaid
erDiagram
  WORKSPACES ||--o{ FLOWS : has
  FLOWS ||--o{ FLOW_VERSIONS : "immutable versions"
  FLOWS ||--o{ FLOW_TRIGGERS : "active triggers"
  FLOW_VERSIONS ||--o{ FLOW_RUNS : executes
  CONTACTS ||--o{ FLOW_RUNS : "per-contact state"
  FLOW_RUNS ||--o{ FLOW_RUN_STEPS : logs
  FLOW_RUNS ||--o{ OUTBOUND_MESSAGES : sends
  WORKSPACES ||--o{ SEQUENCES : "follow-up drips"
  SEQUENCES ||--o{ SEQUENCE_ENROLLMENTS : enrolls

  WORKSPACES ||--o{ KNOWLEDGE_SOURCES : has
  KNOWLEDGE_SOURCES ||--o{ KNOWLEDGE_CHUNKS : "chunks + embeddings"

  WORKSPACES ||--o{ PRODUCTS : sells
  PRODUCTS ||--o{ PRODUCT_VARIANTS : has
  PRODUCT_VARIANTS ||--o{ ORDER_ITEMS : in
  CONTACTS ||--o{ ORDERS : places
  ORDERS ||--o{ ORDER_ITEMS : has
  ORDERS ||--o{ PAYMENTS : "customer payments"
  CONVERSATIONS ||--o{ ORDERS : "originated in"

  ORGANIZATIONS ||--o{ SUBSCRIPTIONS : has
  PLANS ||--o{ PLAN_PRICES : "per currency/interval/provider"
  PLANS ||--o{ PLAN_ENTITLEMENTS : grants
  SUBSCRIPTIONS }o--|| PLAN_PRICES : on
  SUBSCRIPTIONS ||--o{ INVOICES : bills
  INVOICES ||--o{ BILLING_PAYMENTS : "paid by"
  ORGANIZATIONS ||--o{ USAGE_RECORDS : meters
  ORGANIZATIONS ||--o{ CREDIT_LEDGER : "AI credits"

  FLOW_VERSIONS { uuid id PK
    uuid flow_id FK
    int version
    jsonb graph "nodes+edges"
    text status "draft|published|archived"
    uuid published_by }
  FLOW_RUNS { uuid id PK
    uuid workspace_id
    uuid flow_version_id
    uuid contact_id
    uuid conversation_id
    text status "running|waiting|completed|failed|cancelled"
    text current_node_id
    jsonb context
    timestamptz next_wake_at
    text wait_kind "delay|reply|event"
    int step_seq
    text dedupe_key UK }
  FLOW_RUN_STEPS { uuid id PK
    timestamptz created_at PK
    uuid run_id
    int seq
    text node_id
    text status
    jsonb input
    jsonb output
    text error }
  OUTBOUND_MESSAGES { uuid id PK
    uuid workspace_id
    uuid channel_account_id
    uuid contact_identity_id
    text idempotency_key UK
    text state "pending|sending|sent|failed|unknown"
    text external_id
    int attempts
    text policy "standard|tag|template" }
  KNOWLEDGE_CHUNKS { uuid id PK
    uuid workspace_id
    uuid source_id
    text content
    vector embedding
    jsonb metadata }
  PRODUCT_VARIANTS { uuid id PK
    uuid product_id
    text sku
    bigint price_minor
    char currency
    int stock_qty }
  ORDERS { uuid id PK
    uuid workspace_id
    text number
    uuid contact_id
    text status
    bigint total_minor
    char currency
    text payment_method "cod|bkash|card|..." }
  PLAN_ENTITLEMENTS { uuid plan_id PK
    text key PK "contacts.max, seats.max, ai.credits.monthly, feature.flows"
    bigint limit_value
    bool enabled }
  SUBSCRIPTIONS { uuid id PK
    uuid organization_id
    text provider "paddle|stripe|bkash|sslcommerz|manual"
    text provider_ref
    text status "trialing|active|past_due|grace|canceled"
    timestamptz current_period_end }
  USAGE_RECORDS { uuid organization_id PK
    text meter PK
    date period_start PK
    bigint quantity }
```

Remaining tables not drawn: `post_*` media, `saved_replies`, `segments` (saved contact filters), `broadcasts`, `notifications`, `outgoing_webhook_endpoints`/`outgoing_webhook_deliveries`, `integrations`, `files`, `idempotency_keys` (public API), `feature_flags`.

### 3.4 Key indexes

```sql
-- inbox list views (the hottest queries)
CREATE INDEX ON conversations (workspace_id, status, last_message_at DESC);
CREATE INDEX ON conversations (workspace_id, assignee_user_id, status, last_message_at DESC);
CREATE INDEX ON conversations (workspace_id, team_id, status, last_message_at DESC);
CREATE UNIQUE INDEX ON conversations (channel_account_id, contact_id) WHERE status <> 'closed'; -- 1 open thread per contact/channel (policy choice)

-- message timeline: keyset pagination
CREATE INDEX ON messages (conversation_id, created_at DESC);         -- per partition
CREATE UNIQUE INDEX ON messages (channel_account_id, external_id, created_at) WHERE external_id IS NOT NULL; -- dedup (see note)

-- identity resolution
CREATE UNIQUE INDEX ON contact_identities (channel_account_id, external_user_id);
CREATE INDEX ON contacts (workspace_id, email) WHERE email IS NOT NULL;
CREATE INDEX ON contacts (workspace_id, phone_e164) WHERE phone_e164 IS NOT NULL;
CREATE INDEX ON contacts USING gin (workspace_id, display_name gin_trgm_ops); -- needs btree_gin
CREATE INDEX ON contacts USING gin (custom_fields jsonb_path_ops);

-- automation scheduler
CREATE INDEX ON flow_runs (next_wake_at) WHERE status = 'waiting' AND wait_kind = 'delay';
CREATE INDEX ON flow_runs (workspace_id, contact_id) WHERE status IN ('running','waiting');
CREATE INDEX ON flow_triggers (workspace_id, trigger_type) WHERE enabled;

-- comments / posts
CREATE UNIQUE INDEX ON comments (channel_account_id, external_id);
CREATE INDEX ON comments (workspace_id, post_id, created_at DESC);

-- RAG (details in the AI doc)
CREATE INDEX ON knowledge_chunks USING hnsw (embedding vector_cosine_ops);  -- + workspace_id filter / partial or partitioned by tenant cohort
```

### 3.5 Partitioning and retention

| Table | Partitioning | Retention |
|---|---|---|
| `messages` | `RANGE (created_at)`, **monthly**, via `pg_partman` | Hot 12–24 months; older partitions detached → Parquet in S3 (restorable) |
| `webhook_events` (raw) | `RANGE (received_at)`, **daily** | 14–30 days (drop partitions: no `DELETE` vacuum storms) |
| `flow_run_steps` | monthly | 90 days |
| `audit_logs` | monthly | 1–2 years (plan-dependent) |
| `usage_events` (if kept in PG) | daily | Roll up into `usage_records`, then drop |
| `outgoing_webhook_deliveries` | daily | 30 days |

**Partitioning note (uniques):** Postgres requires the partition key inside any unique index on a partitioned table. For message dedup, set `created_at` to the **provider's event timestamp** (deterministic for the same Meta `mid`). Then `UNIQUE (channel_account_id, external_id, created_at)` dedups retries correctly. Use `received_at` as a separate column for ingestion time. Outbound messages use the time the job was created.

Use **BRIN** indexes on `created_at` for the big append-only tables (audit, webhook_events), and keep B-tree indexes minimal on the write-hot `messages` table.

---

## 4. Webhook ingestion pipeline

### 4.1 Flow

```mermaid
flowchart LR
  Meta[Meta Webhooks<br/>Messenger/IG/WA/Feed] -->|HTTPS POST| CF[Cloudflare<br/>WAF, no caching, no body rewrite]
  CF --> ING[ingest service<br/>Fastify, N replicas]
  ING -->|1 verify X-Hub-Signature-256 on raw body| ING
  ING -->|2 INSERT raw, ON CONFLICT DO NOTHING| RAW[(webhook_events<br/>daily partitions)]
  ING -->|3 enqueue event id| Q1[[BullMQ: inbound.normalize]]
  ING -->|4 200 OK < 200ms| Meta
  Q1 --> NORM[normalizer workers<br/>split entry/messaging/changes]
  NORM -->|group = conversation key| Q2[[inbound.process<br/>ordered per conversation]]
  Q2 --> PROC[processor: resolve contact identity,<br/>upsert conversation, insert message,<br/>update 24h window, outbox events]
  PROC --> OUTBOX[(outbox)]
  OUTBOX --> RT[Centrifugo publish]
  OUTBOX --> AUTO[[automation.trigger]]
  OUTBOX --> AIQ[[ai.respond]]
  OUTBOX --> CWH[[customer webhooks]]
  PROC -->|media URLs| MEDIA[[media.rehost → S3/R2]]
  Q1 -. failures .-> DLQ[[DLQ + replay UI]]
```

### 4.2 Requirements and how they're met

| Requirement | Design |
|---|---|
| **Fast ack (<200 ms)** | The ingest handler does only verify → one INSERT → one Redis enqueue → 200. No tenant lookups, no Graph API calls. p99 target < 50 ms. Isolated deployable, so API deploys or incidents don't affect it. |
| **Signature verification** | Compute HMAC-SHA256 of the **raw bytes** with the App Secret and compare against `X-Hub-Signature-256` (`sha256=` prefix) with `timingSafeEqual`. Reject the legacy SHA-1 header. Disable body parsing before verification. Support **two app secrets** during rotation. The signature has no timestamp, so there is no built-in replay protection; dedup covers that ([Meta Messenger webhooks](https://developers.facebook.com/docs/messenger-platform/webhooks), [Hookdeck guide](https://hookdeck.com/webhooks/platforms/guide-to-facebook-webhooks-features-and-best-practices)). Also handle the GET `hub.challenge` verify handshake. |
| **Raw event store** | `webhook_events(id, provider, object, received_at, signature_ok, body_sha256, body jsonb, status, attempts, error)`, unique on `(provider, body_sha256, received_at::date)` for exact duplicate redelivery. The raw store is the **source of truth for replay/backfill** and for debugging Meta behaviour. Payloads can contain PII, so keep retention short and encrypt at rest. |
| **Idempotency / dedup** | Three layers: (1) raw body hash; (2) per-item keys: message `mid`, `(watermark, sender)` for read/delivery, comment `id + verb`, WA `messages[].id` / `statuses[].id + status`; checked with Redis `SET NX EX 7d` as a fast path; (3) DB unique constraints as the final guard. Processing is **upsert-based**, so reprocessing is harmless. |
| **Queue fan-out** | One HTTP payload can batch many `entry[]` items for different pages/tenants. The normalizer splits it into one normalized event per item and resolves `channel_account_id → workspace_id` (Redis-cached map). Unknown pages are logged and dropped (disconnected tenant). |
| **Ordering per conversation** | Meta does not guarantee delivery order, so ordering is enforced in two places: (a) **processing**: serialize per `(channel_account_id, external_user_id)` with **BullMQ Pro groups** (group concurrency = 1) ([BullMQ Pro groups](https://docs.bullmq.io/bullmq-pro/groups/concurrency)), or the OSS alternatives GroupMQ or a Postgres advisory lock per conversation key; (b) **display**: sort by provider timestamp, not arrival time. Status events (delivered/read) are **monotonic upserts** (`status = greatest(status, new)`) so late arrivals can't regress state. |
| **Retries / DLQ** | BullMQ exponential backoff (e.g., 10 attempts, 1s→30min). Then the job goes to the `failed` set / DLQ queue with an alert. An admin "replay" tool re-enqueues from `webhook_events` by id, time range, tenant, or status. If the DB/Redis is down, ingest returns **5xx so Meta retries** (Meta retries for hours, reportedly up to ~36h, and WA events can be lost after long outages: [Hookdeck Threads](https://hookdeck.com/webhooks/platforms/guide-to-threads-webhooks-features-and-best-practices), [Hookdeck WhatsApp](https://hookdeck.com/webhooks/platforms/guide-to-whatsapp-webhooks-features-and-best-practices)). Optional hardening: a local disk spool or a second Redis as a write-ahead buffer. |
| **Backfill** | On channel connect: import recent conversations/messages and posts/comments via the Graph APIs (paged, rate-limited, run as a resumable job with cursor checkpoints in `channel_accounts.sync_state`). After an outage (gap detected by "last event at" monitors per account): run a reconciliation job over the gap window. Backfilled messages use the same upsert/dedup path. |
| **Echoes & multi-app** | Handle `is_echo` messages (sent by Page Inbox or other apps) as outbound `sender_type=external_app`, matched to our own sends by `mid` to avoid duplicates. |
| **Media** | Meta CDN/attachment URLs expire, so a `media.rehost` job downloads to S3/R2 (size/type limits, AV scan optional), and `message_attachments.storage_key` serves via signed URLs. |
| **Payment webhooks** | The same ingest service and pattern for Paddle/Stripe/SSLCommerz IPN/bKash callbacks, each with provider-specific verification (Paddle/Stripe signatures; SSLCommerz IPN must be **validated server-side via the validation API**, never trusted from the callback alone). |

---

## 5. Real-time (agent inbox, typing, presence)

### 5.1 Recommendation: Centrifugo

- Self-hosted **Go** server for WebSocket/SSE/HTTP-streaming with **channels, presence, history + recovery after reconnect**, and horizontal scale through a Redis or NATS broker ([Centrifugo vs alternatives](https://toolradar.com/compare/centrifugo-vs-socket-io)). The Node API stays stateless: it **publishes** via Centrifugo's HTTP/gRPC API and never holds sockets.
- Compared with **Socket.io + Redis adapter**: Socket.io needs sticky sessions, keeps socket state in Node memory, and you build history/recovery yourself ([Ably's comparison](https://ably.com/compare/ably-vs-socketio), vendor-biased). It is acceptable for MVP, but Centrifugo costs about the same effort and scales further.
- Compared with **Ably/Pusher**: zero ops, but per-message/connection pricing becomes a material COGS line at millions of events/day. Consider them only if the team cannot run one more stateless container.

### 5.2 Channel design and auth

| Channel | Who subscribes | Payloads |
|---|---|---|
| `inbox:{workspaceId}` | All members with `inbox.view` (server filters what's published: no message bodies) | conversation upserted (status, assignee, last_message_preview, unread) |
| `inbox:{workspaceId}:team:{teamId}` | Members of a team (restricted-visibility workspaces) | same, scoped |
| `conv:{conversationId}` | Agents who have the conversation open | message created/updated/status, typing, notes, AI draft |
| `user:{userId}` | Each user (personal) | notifications, assignment, mentions, session revocation |
| `presence:{workspaceId}` | Members | Centrifugo presence (online agents) |

- The client gets a **short-lived connection JWT** (5–10 min, refreshed by the API) from `GET /realtime/token`. Private channels use **subscription tokens**, or Centrifugo's **subscribe proxy** to the API, which checks RBAC, including whether the agent may see this conversation.
- **Transactional outbox:** DB changes write an `outbox` row in the same transaction. A relay worker publishes to Centrifugo (and the automation/webhook queues). This keeps the UI consistent with the DB and survives crashes.
- **Reconnect:** Centrifugo history (e.g., last 100 publications, 5 min TTL) plus `recover: true`. If recovery fails, the client refetches via REST with an `updated_since` cursor.
- **Typing:** agent typing is a client→server publish (via publish proxy) relayed to `conv:{id}` (ephemeral, not persisted). Customer-facing typing goes to Meta (`sender_action: typing_on`), debounced. Contact typing isn't provided by all channels.
- **Presence/availability:** Centrifugo presence for "online". "Available for assignment" is an explicit status in `workspace_members.availability`, with a heartbeat-backed Redis key `avail:{ws}:{user}` (TTL 60s) used by the auto-assignment router.
- **Collision detection:** "X is replying" uses a Redis lock (`replying:{conversationId}` TTL 30s) broadcast on `conv:` channel.

---

## 6. Automation execution engine

### 6.1 Model

- **Flow** = a visual graph (nodes + edges) stored as JSON in `flow_versions.graph`. **Published versions are immutable.** Runs pin a version, so editing a flow never breaks in-flight runs (optional "migrate waiting runs" tool later).
- Node types: Triggers (keyword/intent, new message, comment on post (+keyword), story mention/reply, ref link/QR, tag added, field changed, order status changed, form submitted, webhook in, schedule/date-field), **Conditions** (field/tag/segment/time/window-open/channel), **Actions** (send message/media/carousel/quick replies, send template, private reply to comment, add/remove tag, set field, assign/handoff to human, AI step, create order/lead, HTTP request, notify team), **Waits** (delay, wait-until datetime, **wait for reply with timeout**, wait for event), **Control** (split A/B, goto, jump to flow, end).
- **Sequences/follow-ups** use the same runtime: a flow with delays plus enrollment rules (stop on reply, stop on purchase).

### 6.2 Engine choice

| Option | For | Against |
|---|---|---|
| **Postgres state machine + BullMQ timers (recommended for MVP→Series A)** | Flows are **interpreted graphs**, so run state is just `(current_node, context, wait)`; it fits a table. Millions of idle waiting runs cost one row each, with no engine history. Easy to query ("who is waiting in step 3?"), easy to cancel per contact, plain SQL analytics. One fewer system to operate. | You own the correctness: timers, retries, idempotency, versioning. Must be designed carefully (below). |
| **Temporal** (self-hosted or Cloud) | Battle-tested durable execution, timers, retries, visibility; best when steps are long-lived code-defined workflows ([Upstash comparison](https://upstash.com/blog/durable-workflow-engines-compared-every-major-option-in-2026)) | One workflow per (contact × flow) means very high workflow counts and per-action billing on Cloud; self-hosting needs Cassandra/Postgres + several services; deterministic-code constraints; interpreted visual graphs map awkwardly onto workflow code |
| **Restate / Inngest / Trigger.dev** | Lighter durable execution; Inngest/Trigger are low-ops | Managed-service cost per step at high volume; message hot path coupled to a vendor |

**Recommendation:** build the interpreter on Postgres + BullMQ behind a `FlowRuntime` interface. Re-evaluate Temporal or Restate when you have complex long-running **code** workflows (e.g., order fulfilment sagas, multi-system integrations) or when the sweeper becomes a bottleneck.

### 6.3 Execution semantics

```
event (normalized, from outbox)
  → trigger matcher (flow_triggers cached per workspace in Redis; keyword trie / intent from AI layer)
  → entry guard: re-entry policy (once | once per N days | always), one active run per (flow, contact), global contact "do not disturb" / human-handoff lock
  → create flow_run (dedupe_key = flow_id:contact_id:event_id → UNIQUE ⇒ exactly one run per triggering event)
  → enqueue automation.step(run_id) with BullMQ group = contact_id (serialize everything per contact)

automation.step(run_id):
  BEGIN; SELECT ... FROM flow_runs WHERE id=$1 FOR UPDATE;   -- run-level lock
  if status not runnable → ack & exit (idempotent)
  loop over synchronous nodes (conditions, set field, tag) up to N per tick:
     execute node; append flow_run_steps(seq); advance current_node
  on side-effecting node (send / HTTP / AI):
     create child job with idempotency key = run_id:step_seq  → exit tick
  on wait node:
     status='waiting', next_wake_at / wait_kind=reply|event, schedule BullMQ delayed job(jobId = run_id:step_seq)
  COMMIT
```

- **Delays and scheduling:** a BullMQ delayed job (with a deterministic `jobId` to dedupe) is the fast path. A **sweeper** (`SELECT ... WHERE status='waiting' AND next_wake_at <= now() FOR UPDATE SKIP LOCKED LIMIT 500`) is the safety net in case Redis loses delayed jobs. Postgres is the source of truth, Redis is only an accelerator. Wait-until computations respect the **workspace/contact timezone** and optional "send window" (e.g., only 9am–9pm).
- **Wait for reply:** inbound messages for a contact first check `flow_runs WHERE contact_id=? AND wait_kind='reply'` and resume them. The timeout runs as a delayed job on the same node path (whichever fires first wins via the row lock plus a `step_seq` compare-and-set).
- **Per-contact state:** `flow_runs.context` (variables, captured answers), contact custom fields (persistent), and the conversation's `handled_by` (ai|human|automation) to prevent bots replying over humans.
- **Human handoff:** assigning to a human pauses automation/AI on that conversation (configurable auto-resume after X hours of agent inactivity).
- **Loop protection:** max steps per run, max runs per contact per hour, and goto-cycle detection at publish time.
- **Versioning:** publishing validates the graph (reachability, required fields, 24h-window-safe paths for WA) and writes a new `flow_versions` row.

### 6.4 Meta messaging-window awareness (policy layer)

Exact rules belong to the Meta research doc. The platform needs a **`MessagingPolicy` service** consulted by every outbound send (agent, AI, automation, broadcast):

- `contact_channel_state.last_inbound_at` → `window_expires_at = last_inbound_at + 24h` (updated by the inbound processor; comments open a private-reply allowance tracked separately).
- `evaluate(identity, messageKind) → ALLOW_STANDARD | ALLOW_WITH_TAG(tag) | REQUIRE_TEMPLATE | DENY(reason)`.
- Flow builder support: a **"window open?" condition** node and an automatic "outside window" branch on send nodes (e.g., WA → approved template; Messenger → permitted message tag such as human-agent where eligible; otherwise skip and log).
- Delays that would cross the window boundary show a **design-time warning** in the builder.
- Broadcasts are checked per recipient at send time (not at scheduling time).

### 6.5 Outbound send pipeline (rate-limit aware, idempotent)

```mermaid
flowchart LR
  SRC[agent reply / AI / flow / broadcast] --> OM[(outbound_messages<br/>idempotency_key UNIQUE, state=pending)]
  OM --> Q[[outbound.send<br/>group = channel_account_id]]
  Q --> POL{MessagingPolicy}
  POL -->|deny| FAILP[state=failed: policy]
  POL -->|ok| TB{token bucket<br/>per page / WA number / app}
  TB -->|no tokens| DELAY[re-delay with jitter]
  TB --> SEND[ChannelAdapter.send<br/>Graph API]
  SEND -->|2xx + mid| SENT[state=sent, external_id]
  SEND -->|throttle error| BACKOFF[group pause / backoff,<br/>lower bucket rate]
  SEND -->|timeout/5xx| UNK[state=unknown → reconcile]
  SEND -->|token invalid| REAUTH[channel needs_reauth + notify]
```

- **Per-destination rate limiting:** BullMQ Pro **groups keyed by `channel_account_id`** with group rate limits and concurrency ([BullMQ Pro rate limiting](https://docs.bullmq.io/bullmq-pro/groups/rate-limiting)), plus a Redis Lua **token bucket** for app-level and per-number tiers (WA messaging tiers and throughput, Graph app usage headers). Read Meta's usage headers (e.g., `X-Business-Use-Case-Usage`) after each call and **adapt the bucket rate dynamically**. On throttle errors, **pause that group only** so other tenants keep flowing.
- **Priorities:** separate priority lanes: agent replies > AI replies > flow messages > broadcasts. Broadcasts must never starve conversational replies (separate queue, lower group concurrency).
- **Idempotent sends:** Meta send APIs don't provide a general client idempotency key, so exactly-once isn't possible. The goal is **at-most-once per idempotency key, with ambiguity surfaced**:
  1. Write `outbound_messages` with a unique `idempotency_key` (`run_id:step_seq`, `client_msg_uuid` from the agent UI, `broadcast_id:contact_id`) **before** calling Meta.
  2. Worker: `UPDATE ... SET state='sending' WHERE id=? AND state='pending'` (compare-and-set). If 0 rows were updated, another worker owns it, so exit.
  3. On a clear success, store the `mid`. On a definitive 4xx, mark `failed`. On timeout/connection reset, mark `unknown`: **do not blindly retry**. Reconcile via echo webhooks (`is_echo` with matching text/metadata within N seconds) or, for WA, status webhooks. Retry only after the reconciliation window expires (configurable per message kind; agent messages show a "may not have been delivered, retry?" UI).
- **Delivery status:** `delivered/read` webhooks update `messages.status` monotonically and drive analytics and the "wait for read" condition.

---

## 7. Authentication and authorization

### 7.1 Authentication

- **Library:** **Better Auth** (TypeScript, self-hosted, MIT): email+password, Google OAuth, **TOTP 2FA + backup codes**, **passkeys**, email verification, organization plugin ([overview](https://dev.to/pickuma/better-auth-review-the-self-hosted-framework-agnostic-auth-library-for-2026-611), [comparison](https://www.pkgpulse.com/guides/better-auth-vs-lucia-vs-nextauth-2026)). Reports say Better Auth joined Vercel in July 2026 and that its team maintains Auth.js. Verify the project's governance before committing; the data stays in your Postgres either way, which limits lock-in. Managed alternatives (Clerk, WorkOS) cut build time but add per-MAU cost. WorkOS is worth it later for **enterprise SSO/SAML/SCIM**.
- **Passwords:** Argon2id; breached-password check (HIBP k-anonymity); rate limiting + exponential lockout per account and IP; Cloudflare Turnstile on signup/login after failures.
- **Sessions vs JWT:** for the dashboard, use **server-side sessions** (opaque random ID in an `HttpOnly; Secure; SameSite=Lax` cookie on the app domain, session row in Postgres, Redis-cached). They allow **instant revocation** (role change, "log out all devices", suspicious-login kill), which matters for a team product. Use **JWTs only** where needed: short-lived Centrifugo connection tokens, internal service-to-service calls, and signed links. CSRF: SameSite cookies + Origin check + a CSRF token for state-changing requests.
- **2FA policy:** workspace owners can **enforce 2FA** for all members (higher plans). Step-up re-auth is required for sensitive actions (connect/disconnect channels, export contacts, API key creation, billing changes, delete workspace).
- **Meta login:** Facebook Login for Business / Embedded Signup is used to **connect channels** (not as a user login). Those tokens go to the token vault (§2.3), not into the auth system.

### 7.2 Authorization: RBAC plus resource scoping

- **Permission catalog** in code (`packages/authz`), e.g. `inbox.view.all`, `inbox.view.team`, `inbox.view.assigned`, `conversation.reply`, `conversation.assign`, `contact.export`, `flow.edit`, `flow.publish`, `channel.manage`, `catalog.manage`, `order.manage`, `analytics.view`, `billing.manage`, `members.manage`, `apikeys.manage`, `ai.configure`.
- **System roles:** Owner, Admin, Manager, Agent, Viewer (plus "Analyst" if needed). **Custom roles** (a permission-set picker) on higher plans: rows in `roles` + `role_permissions`.
- **Resource-level rules** (attribute-based, evaluated in a policy function, mirrored in SQL filters):
  - Inbox visibility: `all` | `team` (conversation.team_id ∈ user teams) | `assigned` (assignee = user).
  - Channel restrictions: member ↔ allowed channel_accounts (optional).
  - Ownership: e.g., agents can edit their own notes only.
- **Enforcement points:** NestJS guard (`@Requires('flow.publish')`) → service-level policy check on the loaded resource (prevents BOLA/IDOR) → RLS as the tenant backstop. The **same policy module** feeds the UI (hide buttons) and Centrifugo subscribe-proxy checks. Permissions are cached in the session per workspace and invalidated on role change via `user:{id}` channel + session version bump.
- If relationship-based sharing (agencies with client sub-accounts, per-record sharing) grows complex, consider **OpenFGA/SpiceDB** later. It isn't needed for MVP.

### 7.3 API keys (public API)

- Format `sac_live_<prefix8>_<secret32>` (and `sac_test_…`). Store `prefix` plus **SHA-256(secret)** (high-entropy secrets don't need slow hashing); show the key once.
- Scoped to **one workspace**, with explicit scopes (subset of permissions), optional IP allowlist, expiry, `last_used_at`, and rotation (two active keys). Revocation takes effect immediately (Redis cache TTL ≤ 60s).
- OAuth 2.0 apps for third-party integrators come later (marketplace phase).

### 7.4 Audit logs

- Append-only `audit_logs` (monthly partitions) record **who** (user/api_key/system/automation), **what** (`action` like `channel.connected`, `member.role_changed`, `contact.exported`, `flow.published`, `apikey.created`, `billing.plan_changed`, `data.deleted`), **target**, **diff** (redacted), IP, UA, request_id, and timestamp.
- Written in the same transaction as the change (or via outbox). The runtime role has `INSERT` only on this table: no `UPDATE/DELETE`.
- Exposed in the UI (Admin+) and via API, with retention by plan. Internal staff access to tenant data (support impersonation) is **separately audited and tenant-visible**.

---

## 8. Billing, limits and metering

### 8.1 Architecture: provider-agnostic core

```
Plans ─ PlanPrices (currency, interval, provider)            ← catalog (versioned; grandfathering)
      └ PlanEntitlements (limits & feature flags)
Subscriptions (provider, status, period) ─ Invoices ─ BillingPayments
EntitlementService.check(org, key, delta)                    ← used everywhere
Meters → usage_events → usage_records (per period)           ← AI credits, messages, contacts, broadcasts
CreditLedger (AI credits: grants, top-ups, consumption)      ← double-entry style, idempotent
ProviderAdapters: Paddle | Stripe | bKash | SSLCommerz | Manual(bank transfer)
```

The app **never** calls a payment provider to decide access. Access derives from internal `subscriptions.status` + entitlements, which provider webhooks update.

### 8.2 Payment rails

| Rail | Use | Recurring | Notes |
|---|---|---|---|
| **Paddle Billing** (recommended international) | USD/EUR cards, PayPal, Apple/Google Pay | Yes (native subscriptions, dunning) | **Merchant of Record**: Paddle handles global VAT/sales tax and invoicing; higher fee (~5% + $0.50 cited) ([Paddle vs Stripe](https://flaviocopes.com/payment-providers/stripe-vs-paddle/), [Freemius](https://freemius.com/blog/paddle-vs-stripe/)). Bangladesh isn't reported on Paddle's unsupported list, but confirm seller onboarding and payout with Paddle directly ([globalsolo](https://www.globalsolo.global/blog/us-bank-account-bangladeshi-founder-getting-paid-2026)). |
| **Stripe Billing** (alternative) | Same | Yes | **Not available to Bangladesh-registered entities**. Needs a US/UK/SG entity (e.g., via Atlas). Lower fees, but you own tax registration/filing unless you use Stripe's MoR offering ([globalsolo](https://www.globalsolo.global/blog/us-bank-account-bangladeshi-founder-getting-paid-2026), [Stripe vs Paddle](https://designrevision.com/blog/stripe-vs-paddle)). |
| **bKash Tokenized Checkout** (BD) | BDT, most popular MFS | **Yes via "agreement" flow**: create agreement → execute → `agreementID`; later charges are created against the agreement (subject to bKash merchant approval) ([bKash PGW T&C](https://www.bkash.com/page/tokenized_checkout), [bkash-rs SDK docs](https://docs.rs/crate/bkash-rs/latest/source/README.md)) | You run the **subscription scheduler and dunning yourself**. Each renewal is an idempotent charge job. |
| **SSLCommerz** (BD) | BDT cards, Nagad/Rocket/other MFS, net-banking | **No recurring API found** ([official v4 docs](https://developer.sslcommerz.com/doc/v4/); third-party claims no recurring) | "Prepaid period" model: invoice + pay link before renewal; grace period; optional discount for 6/12-month prepay. Always validate IPN server-side. |
| **Manual / bank transfer** | Agencies, annual BD deals | — | Admin marks invoice paid; audited. |

Pricing: maintain **separate BDT price points** (not FX-converted USD) with local VAT handling for BD. Get BD tax advice: MoR coverage applies only to the Paddle rail.

### 8.3 Subscription state machine (owned internally for BD rails, mirrored for Paddle/Stripe)

`trialing → active → (renewal due) → past_due → grace (feature-limited, e.g. AI & broadcasts off) → suspended (read-only) → canceled`, with `reactivated` back to active. Renewal jobs, reminder emails (T-7, T-3, T-0, +3), and retry schedule for bKash agreement charges run in the `billing` worker. All provider webhooks pass through the ingest pipeline (signature/validation → dedup → idempotent state transition).

### 8.4 Limits enforcement and metering

| Meter / limit | Type | Enforcement |
|---|---|---|
| Seats, workspaces, channels | Hard, count-based | Checked transactionally at create time (`SELECT count(*) ... FOR UPDATE` on org row, or a counter row) |
| Contacts (unique, per month or total) | Hard/soft | Counter in Redis (fast) + nightly reconciliation from Postgres; soft cap with warnings at 80/100%, hard cap at 110% |
| Messages / conversations per month | Soft with overage or upgrade prompt | Increment per outbound/inbound in Redis `INCRBY usage:{org}:{meter}:{period}`; flushed every minute to `usage_records` |
| **AI credits / tokens** | Prepaid **credit wallet** | **Reserve → commit** pattern: reserve estimated credits before the LLM call, commit actual tokens after (credit_ledger rows with idempotency key = ai_request_id). Block AI (fall back to human/automation) at zero balance. Top-ups via any rail. |
| Features (flows, AI agent, API, custom roles, white-label) | Boolean | `EntitlementService.has(org, 'feature.api')` in guards + UI |

Never block **inbound** message ingestion because of limits (data loss and customer trust). Limit outbound automation/AI/broadcast instead, and show banners.

---

## 9. Security, compliance, observability, CI/CD, infrastructure

### 9.1 Security baseline (OWASP ASVS L2 + OWASP API Top 10)

- **Tenant isolation/BOLA:** RLS + policy checks + leak tests (§2.2, §7.2). Use UUIDv7 IDs, but never rely on unguessability.
- **Input/output:** zod validation at every boundary; parameterized SQL only; output encoding in React; strict **CSP** (nonces), `X-Frame-Options`/frame-ancestors, HSTS. Customer-supplied rich content (product descriptions, message templates) is sanitized (DOMPurify server-side).
- **SSRF:** outgoing webhooks, "HTTP request" flow nodes, URL knowledge sources and media fetches all go through an **egress proxy/allowlist** that blocks private IP ranges, metadata endpoints and DNS rebinding (resolve-then-pin), with timeouts and size caps.
- **File uploads:** type sniffing, size limits, private bucket, signed URLs, optional ClamAV scan; never serve uploads from the app origin.
- **Rate limiting:** Cloudflare WAF/rate rules at the edge; app-level limits per IP/user/API key/workspace (Redis sliding window).
- **Secrets:** cloud secrets manager (AWS Secrets Manager/SSM, or Doppler/Infisical) injected at runtime; no secrets in images or repos; gitleaks in CI; tenant secrets via envelope encryption (§2.3).
- **Dependencies/supply chain:** Renovate, `pnpm audit`/OSV-Scanner, lockfile-only installs, Trivy image scans, minimal distroless images, signed images (cosign) later.
- **AI-specific** (details in the AI doc): prompt-injection-safe tool design. The AI may only call **tenant-scoped tools** with server-side authorization, never raw SQL or cross-tenant access.
- **Pen test** before public launch, and annually after.

### 9.2 Privacy and compliance

- **GDPR:** DPA template for customers (they are controllers, we are processor); sub-processor list (cloud, LLM providers, email, payment); data residency statement; **DSAR tooling**: export a contact's data (JSON) and **erase a contact** (hard delete messages/identities/attachments, scrub PII in logs/analytics via contact_id tombstones, delete from search/vector indexes). Workspace deletion has a 30-day grace, then purge plus DEK destruction (crypto-shred). Backups expire within 35 days, which is documented.
- **Meta Platform requirements:** a **Data Deletion Request Callback**: Meta POSTs a `signed_request` (HMAC-SHA256 with the app secret) that contains the app-scoped `user_id`. Verify it, enqueue deletion of all matching `contact_identities` (and linked data where that identity is the sole one) across tenants, and return `{ url, confirmation_code }` with a status page ([Meta docs](https://developers.facebook.com/docs/development/create-an-app/app-dashboard/data-deletion-callback)). Also handle **deauthorize** callbacks (page/app removal → mark channel disconnected, stop sends, purge tokens), and maintain a privacy policy URL, data-use checkup, and App Review evidence. Keep a `data_deletion_requests` table for proof of compliance.
- **Bangladesh:** monitor the national personal-data-protection framework for localization/consent requirements (verify the current status with counsel). Keep the architecture region-portable: IaC plus the DB-per-silo option.
- **Retention controls** per workspace (e.g., auto-delete messages older than N months) on higher plans.

### 9.3 Observability

- **OpenTelemetry** SDK in all Node processes (HTTP, pg, ioredis, BullMQ instrumentation). Trace context propagates **through queue jobs** (inject `traceparent` into job data), so a trace runs from webhook → normalize → process → AI → send.
- Backend: **Grafana Cloud** (Tempo/Loki/Mimir; free tier is enough for MVP) or self-hosted LGTM. **Sentry** for exceptions + frontend errors/replays.
- Logs: pino JSON with `workspace_id`, `request_id`, `trace_id`, `job_id`; PII/token redaction.
- **Key SLIs/alerts:** webhook ack p99 and 5xx rate; **ingest-to-inbox latency** (Meta timestamp → Centrifugo publish) p95 < 2 s; queue depth/age per queue and per group; outbound send success rate and throttle rate per channel account; flow sweeper lag (`now - min(next_wake_at)` of due runs); AI latency and error rate; DB CPU/replication lag/connection saturation; per-channel "no events in X hours" (possible broken subscription or token).
- Admin back-office: tenant lookup, channel health, DLQ replay, impersonation (audited), feature flags.

### 9.4 CI/CD

- **GitHub Actions**: Turborepo affected-only builds; lint/typecheck; unit tests (Vitest); integration tests with **Testcontainers** (Postgres + Redis), including the **RLS tenant-leak suite**; contract tests for the public OpenAPI (breaking-change diff with `oasdiff`); Playwright E2E smoke on preview environments.
- **Migrations:** SQL-first (Drizzle Kit generate + hand-edited SQL for RLS/partitions, or Atlas). **Expand/contract** pattern only; migrations run as a separate pre-deploy job with `lock_timeout`; partitions pre-created by `pg_partman` maintenance.
- **Deploy:** Docker images (multi-arch for Graviton/ARM) → ECR → ECS rolling/blue-green (or Kamal/Coolify on VMs). Feature flags (Unleash/GrowthBook or a DB table) decouple deploy from release. Stage → prod with manual approval; automated rollback on error-rate SLO breach.
- **Infra as Code:** Terraform/OpenTofu (or Pulumi TS) for all cloud resources, plus Cloudflare.

### 9.5 Infrastructure options

| | **AWS (ap-southeast-1)** — recommended | DigitalOcean (SGP1/BLR1) | Hetzner + Cloudflare |
|---|---|---|---|
| Managed Postgres | RDS/Aurora, PITR, Multi-AZ, read replicas, RDS Proxy | Managed PG (PITR, standby, replicas) | None first-party (verify): self-run Patroni/CloudNativePG + backups (pgBackRest → object storage) |
| Redis | ElastiCache (Valkey) | Managed Valkey/Redis | Self-run |
| KMS / secrets | **KMS**, Secrets Manager | None (use AWS KMS cross-cloud or Vault/OpenBao) | Vault/OpenBao |
| Compute | ECS Fargate/EC2 Graviton, EKS later | Droplets, App Platform, DOKS | Cloud VMs / dedicated; k3s or Kamal |
| Latency to BD users | Singapore ≈ 40–70 ms | Bangalore closest | EU/US/SG regions (SG pricier) |
| Cost | Highest | Medium | Lowest, but **2026 price increases** (Apr + Jun 2026; dedicated-vCPU CCX up ~2×+) narrowed the gap ([Tom's Hardware](https://www.tomshardware.com/tech-industry/hetzner-to-raise-prices-by-up-to-37-percent-from-april-1), [Northflank](https://northflank.com/blog/hetzner-cloud-server-price-increases), [Hetzner notice](https://docs.hetzner.com/general/infrastructure-and-availability/price-adjustment/)) |
| Ops burden | Low–medium | Low | **High** (you run the DB) |
| Compliance posture | Best (SOC reports, KMS, IAM) | Good | Adequate, more on you |

**Recommendation:** **AWS Singapore + Cloudflare** (DNS, WAF, CDN, R2 for media to avoid S3 egress, Turnstile). Keep costs down with Graviton, no NAT Gateway in MVP (public subnets with tight SGs, or fck-nat), Savings Plans/RIs after 3 months of steady usage, and RDS single-AZ in staging only. **Budget alternative:** DigitalOcean Managed PG/Valkey + Droplets/DOKS + AWS KMS only for the KEK. Avoid Hetzner for the primary DB unless the team has real Postgres ops skills.

### 9.6 MVP infrastructure cost estimate (approximate, USD/month, verify with calculators)

| Component | AWS (Singapore) | DigitalOcean |
|---|---|---|
| Postgres primary (2 vCPU/8 GB class, Multi-AZ/HA standby, 200 GB) + backups | 200–280 (db.m7g.large Multi-AZ ≈ upper bound; t4g.large ≈ lower) | 120–180 (HA cluster) |
| Redis/Valkey (≈3–6 GB, with replica) | 50–100 | 30–60 |
| Compute: api ×2, ingest ×2, workers ×3, scheduler, Centrifugo ×2 (≈6–8 vCPU total) | 150–250 (Fargate Graviton; less on EC2) | 100–160 |
| Load balancer | 25–35 | 12 |
| Object storage + CDN (R2: no egress fees) | 10–30 | 10–30 |
| KMS, Secrets, logs/metrics (Grafana Cloud free → paid) | 20–60 | 20–60 |
| Sentry (team), email (SES/Postmark), Cloudflare Pro | 50–100 | 50–100 |
| Staging environment (smaller, single-AZ) | 80–150 | 50–100 |
| **Total (excl. LLM/AI costs and Meta conversation fees)** | **≈ $600–1,000** | **≈ $400–700** |

A lean pre-launch alternative (single small DB, no HA, two app VMs) runs ≈ $150–300/month on either. **LLM spend will likely dominate COGS**, which is why AI credit metering (§8.4) is mandatory from day 1.

---

## 10. API architecture

### 10.1 Internal (dashboard) vs public

| Option | Pros | Cons | Verdict |
|---|---|---|---|
| **REST + OpenAPI generated from zod** (NestJS + `nestjs-zod`, or `ts-rest`) | One contract serves the dashboard **and** the public API; typed TS client generated for Next.js; cacheable; universally consumable; easy docs (Scalar/Redoc) | Slightly more ceremony than tRPC | **Recommended** |
| tRPC | Fastest DX for TS-only internal APIs | Not suitable as a public API, so you'd maintain two APIs; ties frontend to backend deploys | Skip (or only for a few internal admin endpoints) |
| GraphQL | Flexible reads for complex UIs | Resolver-level authz/N+1/complexity limits are a real tax; caching harder; little benefit here | Not needed |

Conventions: `/v1/...` resources, **cursor pagination** (`?cursor=&limit=`), `Idempotency-Key` header on POSTs (stored 24h in `idempotency_keys`), RFC 9457 problem+json errors, `ETag`/`If-Match` for optimistic concurrency on flows/products, per-key rate-limit headers, `expand=` for related objects. Dashboard-only endpoints live under `/internal/*` (session auth), and public endpoints under `/v1/*` (API key/OAuth), sharing services and policies.

Public API surface (v1): contacts (+ custom fields, tags), conversations (list/assign/close), messages (send, policy-checked), flows (trigger for contact, list), products/variants/inventory, orders, leads/pipelines, webhooks endpoints, usage. Later: an **MCP server** for customers' AI agents.

### 10.2 Outgoing webhooks for customers

- Subscriptions: `outgoing_webhook_endpoints(workspace_id, url, events[], secret_enc, status)`.
- Events: `message.received`, `message.sent`, `message.status_updated`, `conversation.created|assigned|closed`, `contact.created|updated|tag_added`, `order.created|status_changed`, `lead.stage_changed`, `flow.completed`, `comment.received`.
- Follow the **Standard Webhooks** spec: `webhook-id`, `webhook-timestamp`, `webhook-signature` (HMAC-SHA256 over `id.timestamp.body`). It gives replay protection and customer libraries exist. Payloads are thin (ids + key fields + `api_url`) to limit PII spray.
- Delivery: produced from the **outbox**, `webhooks-out` worker with per-endpoint concurrency, exponential retries for ~3 days, **auto-disable** after sustained failure with an email to the owner, delivery logs with response codes, a **manual replay** button, and a test-event button. All deliveries go through the SSRF-safe egress proxy.
- Build vs buy: in-house is fine at MVP (it reuses BullMQ + outbox). **Svix** (managed or OSS server) is worth considering if webhooks become a major integration surface.
- Integrations: Zapier/Make/n8n apps built on the public API + webhooks (phase 2).

---

## 11. Overall runtime architecture

```mermaid
flowchart TB
  subgraph Edge[Cloudflare]
    DNS[DNS/WAF/CDN/Turnstile]
    R2[(R2 media)]
  end
  subgraph App[Compute - one codebase, many roles]
    WEB[Next.js web]
    API[NestJS api<br/>/internal + /v1]
    ING[ingest<br/>Meta + payment webhooks]
    WIN[worker: inbound]
    WOUT[worker: outbound send]
    WAUTO[worker: automation]
    WAI[worker: ai]
    WBILL[worker: billing / webhooks-out / media]
    SCH[scheduler: sweepers, partitions, rollups, dunning]
    CENT[Centrifugo ×2]
  end
  subgraph Data
    PG[(Postgres primary<br/>RLS, partitions)]
    PGR[(read replica)]
    RD[(Valkey/Redis<br/>BullMQ, cache, rate limits, Centrifugo broker)]
    KMS[KMS]
    CH[(ClickHouse - phase 2)]
  end
  Users((Agents / Admins)) --> DNS --> WEB
  WEB --> API
  Users <-->|WebSocket| CENT
  Meta((Meta Platform)) --> DNS --> ING
  PayGW((Paddle / bKash / SSLCommerz)) --> ING
  ING --> PG
  ING --> RD
  RD --> WIN & WOUT & WAUTO & WAI & WBILL
  WIN & WAUTO & WAI & WBILL & API --> PG
  API --> PGR
  WOUT -->|Graph API| Meta
  WAI -->|LLM providers| LLM((LLM APIs))
  API & WIN & WAUTO --> CENT
  WOUT & API --> KMS
  WIN --> R2
```

---

## 12. Phased delivery

| Phase | Platform scope |
|---|---|
| **MVP (≈3–4 months)** | Monorepo; auth (email/pw, Google, TOTP), orgs/workspaces/members, system roles; Messenger + IG + FB comments ingestion (WA if Meta onboarding allows); unified inbox with Centrifugo; contacts/tags/notes/assignment; flow engine v1 (keyword/comment triggers, send, condition, delay, wait-for-reply, tag, handoff); outbound queue with per-page limits + window policy; AI reply hook (from AI doc); product catalog + simple orders (COD/bKash link); Paddle + SSLCommerz/bKash one-time prepaid plans; usage metering + AI credits; audit log; Meta deletion/deauth callbacks; OTel + Sentry |
| **v1.1** | WhatsApp templates/broadcasts with per-number tiers; sequences; bKash agreement auto-renew; custom roles; public API v1 + outgoing webhooks; analytics rollups; 2FA enforcement; data export/erasure UI |
| **Scale** | ClickHouse analytics; BullMQ Pro groups everywhere (or Temporal evaluation); read-replica routing; partition archiving to S3; enterprise SSO (WorkOS); silo DB option; Go ingest gateway if Node ingest becomes a cost hotspot |

## 13. Key risks and open questions

1. **Payments entity:** Is there (or will there be) a non-BD legal entity? This decides Paddle (MoR, works without Stripe) vs Stripe. Confirm Paddle seller approval for the actual entity early.
2. **bKash agreement approval:** recurring (agreement) access requires merchant approval from bKash. Until then, BD renewals are manual pay-links.
3. **BullMQ Pro licence** (groups + group rate limit) vs OSS alternatives (GroupMQ, or per-account queues). Decide before building the outbound sender. Pro is a modest yearly cost and removes a lot of custom code.
4. **Exactly-once sends are impossible** on Meta APIs. Product must accept and surface "unknown" states, especially for broadcasts.
5. **Meta rate limits/tiers and window rules** change frequently. Keep them as config plus the `MessagingPolicy` service, sourced from the Meta research doc.
6. **Better Auth governance** (reported Vercel acquisition, 2026): low lock-in since data is in our DB, but track it.
7. **Hetzner/cloud pricing volatility in 2026:** keep infrastructure in IaC and containers so it stays portable.

---

### Sources

- AWS Prescriptive Guidance, RLS recommendations: https://docs.aws.amazon.com/prescriptive-guidance/latest/saas-multitenant-managed-postgresql/rls.html
- AWS Database Blog, multi-tenant isolation with RLS: https://aws.amazon.com/blogs/database/multi-tenant-data-isolation-with-postgresql-row-level-security
- ClickHouse, multi-tenant SaaS Postgres architecture: https://clickhouse.com/resources/engineering/multi-tenant-saas-postgres-architecture
- Encore, Postgres RLS multi-tenant (Nov 2026): https://encore.dev/articles/postgres-row-level-security-multi-tenant
- Encore, BullMQ alternatives (Oct 2026): https://encore.dev/articles/bullmq-alternatives
- CoderCops, BullMQ vs Inngest vs Temporal 2026: https://blog.codercops.com/blog/background-jobs-bullmq-inngest-temporal-2026
- Upstash, durable workflow engines compared (2026): https://upstash.com/blog/durable-workflow-engines-compared-every-major-option-in-2026
- BullMQ Pro groups, concurrency: https://docs.bullmq.io/bullmq-pro/groups/concurrency · rate limiting: https://docs.bullmq.io/bullmq-pro/groups/rate-limiting
- Centrifugo vs Socket.io: https://toolradar.com/compare/centrifugo-vs-socket-io · Ably vs Socket.io (vendor): https://ably.com/compare/ably-vs-socketio
- Meta Messenger webhooks: https://developers.facebook.com/docs/messenger-platform/webhooks
- Meta Data Deletion Callback: https://developers.facebook.com/docs/development/create-an-app/app-dashboard/data-deletion-callback
- Hookdeck guides (Facebook / WhatsApp / Threads webhooks): https://hookdeck.com/webhooks/platforms/guide-to-facebook-webhooks-features-and-best-practices · https://hookdeck.com/webhooks/platforms/guide-to-whatsapp-webhooks-features-and-best-practices · https://hookdeck.com/webhooks/platforms/guide-to-threads-webhooks-features-and-best-practices
- Better Auth reviews/comparisons: https://dev.to/pickuma/better-auth-review-the-self-hosted-framework-agnostic-auth-library-for-2026-611 · https://www.pkgpulse.com/guides/better-auth-vs-lucia-vs-nextauth-2026
- Drizzle vs Prisma 2026: https://makerkit.dev/blog/tutorials/drizzle-vs-prisma · Drizzle RLS discussion: https://github.com/drizzle-team/drizzle-orm/discussions/2450
- Paddle vs Stripe: https://flaviocopes.com/payment-providers/stripe-vs-paddle/ · https://freemius.com/blog/paddle-vs-stripe/ · https://designrevision.com/blog/stripe-vs-paddle
- Bangladesh founder payments (Stripe/Paddle/Payoneer): https://www.globalsolo.global/blog/us-bank-account-bangladeshi-founder-getting-paid-2026
- bKash Tokenized Checkout T&C: https://www.bkash.com/page/tokenized_checkout · agreement flow (community SDK): https://docs.rs/crate/bkash-rs/latest/source/README.md
- SSLCommerz v4 developer docs: https://developer.sslcommerz.com/doc/v4/
- Hetzner 2026 price changes: https://docs.hetzner.com/general/infrastructure-and-availability/price-adjustment/ · https://www.tomshardware.com/tech-industry/hetzner-to-raise-prices-by-up-to-37-percent-from-april-1 · https://northflank.com/blog/hetzner-cloud-server-price-increases
- Standard Webhooks spec: https://www.standardwebhooks.com/
