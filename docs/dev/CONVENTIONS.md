# Ecom AI Chat: engineering conventions (L1)

Read this before you change code. It covers who owns which folder, how a feature module is built, the tenancy and money rules, and the shared formats for errors, queues, realtime and env vars.

## 1. Repo layout and folder ownership

```
apps/
  web/        Next.js App Router + Tailwind v4 + next-intl            owner: web agent
  api/        NestJS (Fastify) /api/v1 + Better Auth at /api/auth    owner: foundation (core) + feature agents (modules)
    src/config, db, redis, auth, tenancy, queue, realtime, health, common   foundation (core): do not edit without coordinating
    src/modules/<feature>/                                          one folder per feature agent (see the list below)
  ingest/     Fastify Meta webhook receiver                          owner: ingest agent
  worker/     BullMQ workers + scheduler (WORKER_ROLES)              owner: worker agent
packages/
  contracts/  zod DTOs, endpoints map, queue jobs, realtime events   owner: foundation; feature agents may ADD schemas
  shared/     env, logger, crypto, bn/en format, ids, errors         owner: foundation
  db/         Drizzle schema, migrations, seed, tenancy helpers      owner: foundation; feature agents may ADD columns/tables via migrations
  channels/   ChannelAdapter + Meta Graph clients + formatters       owner: channels agent
  ai/         LLMGateway, tools, guardrails, verifier                owner: AI agent
docs/dev/     this file
```

API feature modules (all are already imported in `apps/api/src/app.module.ts`): `workspaces`, `team`, `audit`, `channels`, `meta-callbacks`, `inbox`, `contacts`, `comments`, `catalog`, `orders`, `delivery`, `knowledge`, `ai-settings`, `test-lab`, `playbooks`, `home`, `tutorials`, `admin`, `usage`.

Rules:
- Edit only the folders you own. If you need a change elsewhere (a new contract, a column, a core helper), make the smallest additive change and say so in your report. Never rename or remove what another agent depends on.
- `packages/contracts` is the single source of truth for every request/response, job payload and realtime event. The API validates with it and the web types its client from it. Do not define DTOs anywhere else.
- Dockerfiles, compose files, Caddy and CI belong to the deploy agent.

## 2. How packages are built and consumed

- ESM everywhere (`"type": "module"`, `module: NodeNext`). Relative imports must end in `.js`, even in `.ts` files.
- TypeScript 7 (`tsc` is the native compiler), strict mode, `noUncheckedIndexedAccess`.
- Each package exports `dist/` for runtime and has a custom export condition `@ecom/source` that points at `src/`:
  - `tsconfig.base.json` sets `customConditions: ["@ecom/source"]`, so typechecking and editors read the sources and no build is needed first.
  - `tsconfig.build.json` resets `customConditions: []`, so builds compile against dependencies' `dist/*.d.ts`. Turbo runs `^build` first.
  - `tsx` dev scripts pass `--conditions=@ecom/source` and run the TS sources directly. This applies to ingest, worker and the db scripts.
- The API cannot run on tsx, because Nest DI needs `emitDecoratorMetadata`, which esbuild does not emit. `apps/api/scripts/dev.mjs` runs `tsc --watch` plus `node --watch dist/main.js` instead.
- Browser code (apps/web) may import `@ecom/contracts`, `@ecom/shared/format`, `@ecom/shared/ids` and `@ecom/shared/errors`. It must never import `@ecom/shared` (root), `@ecom/db` or other Node-only modules.
- Dev processes load the root `.env` with `--env-file-if-exists=../../.env`.

Commands (repo root):

| Command | What it does |
|---|---|
| `pnpm dev` | turbo: builds packages, then runs every `dev` in watch mode |
| `pnpm build` / `pnpm typecheck` / `pnpm test` | turbo across the workspace |
| `pnpm db:generate` | drizzle-kit: SQL migration from schema changes |
| `pnpm db:migrate` | applies migrations as `DATABASE_MIGRATION_URL`, then grants DML to `DB_APP_ROLE` |
| `pnpm db:seed` | super-admin, flags, model prices, 6 tutorials and the demo workspace "ডেমো শপ" (demo workspace not in production) |
| `pnpm --filter @ecom/db db:generate:custom --name=<x>` | empty hand-written SQL migration |

## 3. Writing an API module

```ts
// apps/api/src/modules/catalog/catalog.controller.ts
import { Controller, Get, Post } from "@nestjs/common";
import { CreateProductBody, ProductListQuery, type Product, type ProductPage } from "@ecom/contracts";
import { Roles } from "../../common/decorators.js";
import { ZBody, ZQuery } from "../../common/zod.js";
import { CatalogService } from "./catalog.service.js";

@Controller("products")                    // => /api/v1/products (global prefix api/v1)
export class CatalogController {
  constructor(private readonly catalog: CatalogService) {}

  @Get()
  list(@ZQuery(ProductListQuery) q: ProductListQuery): Promise<ProductPage> {
    return this.catalog.list(q);
  }

  @Post()
  @Roles("owner", "admin")
  create(@ZBody(CreateProductBody) body: CreateProductBody): Promise<Product> {
    return this.catalog.create(body);
  }
}
```

```ts
// catalog.service.ts
@Injectable()
export class CatalogService {
  constructor(private readonly tenant: TenantContext, private readonly realtime: RealtimeService, private readonly queues: QueueService) {}

  list(q: ProductListQuery) {
    const ws = this.tenant.workspaceId;
    return this.tenant.run((tx) => tx.select().from(products).where(and(eq(products.workspaceId, ws), isNull(products.deletedAt))));
  }
}
```

Register the controller and providers in your own `<feature>.module.ts`. Core providers are global, so you do not import them: `DB`, `REDIS`, `AUTH`, `API_ENV`, `APP_LOGGER`, `KEY_RING` (inject with `@Inject(TOKEN)`), plus `TenantContext`, `QueueService` and `RealtimeService`.

Paths, methods and access levels must match the `endpoints` map in `packages/contracts/src/endpoints.ts`. If you need a new endpoint, add it there first.

### Access decorators (`apps/api/src/common/decorators.ts`)

| Decorator | Meaning | Matches `access` in `endpoints` |
|---|---|---|
| `@Public()` | no session needed | `public` |
| `@UserScope()` | signed in, no workspace (for example `/me`, `POST /workspaces`, `/tutorials`) | `user` |
| (none) | signed in **and** a member of the selected workspace | `workspace` |
| `@Roles("owner","admin")` | as above, limited to these roles | `roles` |
| `@PlatformAdmin()` / `@PlatformAdmin("super_admin")` | admin console. `super_admin` always passes | `platform` / `platformRoles` |

Parameter decorators: `@CurrentUser()`, `@CurrentWorkspace()` (`{ id, role, ... }`), `@CurrentSession()`, `@ReqCtx()` (the full context, including `impersonation`).

Global guards run in this order: `AuthGuard` (Better Auth session cookie), then `PlatformAdminGuard`, then `TenantGuard`.

How the workspace is chosen:
1. The `X-Workspace-Id` header.
2. If there is no header, the session's active workspace.
3. If there is neither, the user's oldest membership.

If the user is not a member, a platform admin with an active impersonation session is let in as `owner`. In `read_only` mode, every non-GET request fails with `IMPERSONATION_READ_ONLY`. Requests to suspended workspaces fail with `WORKSPACE_SUSPENDED`.

### Validation

Use `@ZBody(schema)`, `@ZQuery(schema)` or `@ZParams(schema)` with schemas from `@ecom/contracts`. A DTO class built with `createZodDto(schema)` also works, through the global `ZodValidationPipe`. Query strings arrive as strings, so contracts use `z.coerce.number()` and `z.stringbool()` for query fields.

## 4. Tenancy rules (non-negotiable)

1. Every tenant table has a `workspace_id uuid not null` column, and every composite index starts with `workspace_id`.
2. Tenant tables have row-level security: `ENABLE` and `FORCE ROW LEVEL SECURITY`, with the policy `workspace_id = current_setting('app.workspace_id')::uuid`. The table list is `RLS_TABLES` in `packages/db/src/schema/index.ts`, and the policies are in `migrations/0002_rls_policies.sql`.
3. Every tenant query runs inside `withWorkspace(db, workspaceId, fn)` (in the API, `TenantContext.run(fn)`). It opens a transaction and calls `set_config('app.workspace_id', id, true)`, which acts like `SET LOCAL` and is safe behind PgBouncer. Without it, queries return **zero rows**: RLS fails closed.
4. Still filter by `workspace_id` explicitly in every query. RLS is the safety net, not the filter.
5. `withSystem(db, fn)` sets `app.bypass_rls = on` for that transaction. Use it only for platform work that has to cross tenants:
   - ingest normalization (page id to workspace)
   - the admin console
   - usage rollups
   - the outbox relay
   - seed

   Every admin-console read or write of tenant data must also write an `audit_logs` row, and impersonation rows are visible to the tenant.
6. Runtime connections (`DATABASE_URL`) use the non-superuser role `ecom_app` (NOBYPASSRLS). Superusers ignore RLS, so the app must never connect as `postgres`. Migrations and seed use `DATABASE_MIGRATION_URL`.
7. Tables that are NOT tenant-scoped have no RLS, and code enforces access to them instead:
   - users, sessions, accounts, verifications
   - workspaces, members, invitations
   - platform_admins, impersonation_sessions
   - webhook_events, data_deletion_requests
   - model_prices, feature_flags, feature_flag_overrides, tutorials
8. Workers take the tenant from the job payload. Every job schema has `workspaceId`, except `inbound.event` and `usage.rollup`.
9. When you add a tenant table:
   1. Add the Drizzle table with `workspaceId` and FK `onDelete: "cascade"`.
   2. Run `pnpm db:generate`.
   3. Create a custom migration with `ENABLE` + `FORCE ROW LEVEL SECURITY` and the `tenant_isolation` policy (copy it from 0002).
   4. Add the table to `RLS_TABLES`.
10. A new workspace gets its defaults (ai_settings, the two delivery zones, both playbooks disabled, the order sequence starting at 1000) from `ensureWorkspaceDefaults`. Better Auth's `afterCreateOrganization` hook calls it, so every creation path is covered.
11. Schema files (`packages/db/src/schema/*`) must not import **runtime** values from other workspace packages, because drizzle-kit loads them unbuilt. Type-only imports are fine.

## 5. IDs, time, money, phone numbers

- **IDs:** UUIDv7 generated by the app (`uuidv7()` from `@ecom/shared/ids`; Drizzle `pk()` does this automatically). External ids (PSID, IGSID, wa_id, mid, page id) are `text`.
- **Time:** `timestamptz` stored in UTC and serialized as ISO-8601 `Z` strings. The business day is Asia/Dhaka (`dhakaDate()`), and `usage_counters.day` uses it.
- **Money:** always an integer number of **poisha** (1 BDT = 100 poisha):
  - DB columns are `*_minor bigint` (Drizzle mode `number`); DTO fields are `*Minor`.
  - Never use floats.
  - Currency is BDT only, so there is no currency column.
  - Display with `formatBDT(minor, locale)`: `৳১,২৫০` in bn, `৳1,250` in en.
  - Parse user or CSV input with `parseTakaToMinor()`, which accepts Bangla digits, `৳`, `tk` and `টাকা`.
  - LLM cost is stored as **micro-USD** integers (`cost_usd_micros`).
- **Phone:** Bangladeshi mobile numbers are normalized to `01XXXXXXXXX`. Use the contracts `BdPhone` schema, which normalizes +880 prefixes and Bangla digits.
- **Order numbers:** per workspace, starting at 1001. Get the next one with `nextSequenceValue(tx, ws, "order")` inside the tenant transaction.

## 6. i18n and formatting

- The UI is Bangla first, with an English toggle. Locales are `bn` and `en`, and the cookie is `NEXT_LOCALE`.
- Message files are `apps/web/messages/{locale}/{namespace}.json`, one namespace per feature (`common`, `inbox`, `catalog`, ...). Keys are `camelCase`, nested by screen or component: `inbox.composer.placeholder`.
- **Error codes:** the UI maps `error.code` to `errors.<CODE>` in the `common` namespace (for example `errors.CHANNEL_WINDOW_CLOSED`). The API `message` is English and developer-facing; never show it raw.
- **Realtime notifications** carry `titleKey` and `params`. The client renders them in the current UI language.
- **Digits follow the UI language** (bn: ০-৯, en: 0-9). Use `formatNumber`, `formatBDT`, `formatTime` (`৩:১২ PM`), `formatDate`, `formatRelativeShort` and `formatCountdown` (the 24h window) from `@ecom/shared/format`.
- **Technical ids stay Latin:** order `#1042` in technical contexts, SKU, page id, phone in inputs. Never pass them through digit localization.
- Tenant content (product names, AI replies) is stored and shown exactly as written.
- Number grouping is lakh-style in both languages: `১,২৫,০০০` and `1,25,000`.

## 7. Error format

Every non-2xx response has this shape (`ErrorResponse` in contracts):

```json
{ "error": { "code": "VALIDATION_FAILED", "message": "Invalid body", "fields": { "items.0.quantity": ["Too small"] }, "requestId": "01J..." } }
```

- Throw `AppError` from `@ecom/shared` (or `@ecom/shared/errors`): `new AppError("INSUFFICIENT_STOCK", "...", { details })`, `AppError.notFound("Product", id)` and so on. Each code's HTTP status is in `ERROR_HTTP_STATUS`.
- Codes are fixed in `ErrorCode` (contracts). To add one, add it there and in `ERROR_HTTP_STATUS`.
- Zod failures become `422 VALIDATION_FAILED` with `fields`. Unknown errors become `500 INTERNAL`; the error is logged and the message hidden.
- Every response carries an `x-request-id` header, and logs include `requestId`, `userId` and `workspaceId`.

## 8. Queues (BullMQ)

- Queue names, payload schemas and defaults are in `packages/contracts/src/queues.ts`:

  | Queue | Typical producer |
  |---|---|
  | `inbound.event` | ingest |
  | `outbound.send` | API, worker |
  | `ai.reply` | worker |
  | `media.rehost` | worker |
  | `playbook.run` | worker |
  | `knowledge.embed` | API |
  | `usage.rollup` | scheduler |

- Names use dots, because BullMQ forbids `:`. The Redis prefix is `${REDIS_PREFIX}:bull`.
- Producers in the API use `QueueService.add(name, payload, opts)`, which validates against `QUEUE_SCHEMAS`.
- Idempotency: use deterministic `jobId`s where duplicates are possible. BullMQ 6 rejects custom ids containing `:` (unless they split into exactly 3 parts), so always use `-` separators: `in-${webhookEventId}` (`JOB_IDS.inbound`), `send-${messageId}` (`JOB_IDS.send`), `embed-item-${id}-${updatedAtMs}`, `pb-${workspaceId}-${dedupeKey}`.
- `ai.reply` is debounced with BullMQ deduplication, never a fixed jobId (finished jobs are kept for an hour and would block later turns). Use `aiReplyJobOptions(conversationId, delayMs)` from `@ecom/contracts`.
- Outbound messages are written to `messages` (`delivery_status = queued`, unique `idempotency_key`) **before** a job is enqueued. The worker does a compare-and-set to `sending`, then sets `sent` or `failed`. On a timeout it sets `unknown` and does not retry blindly (research/10 §6.5).
- Priority lanes on `outbound.send`: agent 1, AI 2, playbook 3.
- Worker roles (`WORKER_ROLES`) map to queues in `WORKER_ROLE_QUEUES`.

## 9. Realtime (Centrifugo)

- Channels (`RT_CHANNELS` in contracts):

  | Channel | Content |
  |---|---|
  | `inbox:{workspaceId}` | list-level events, no message bodies |
  | `conv:{conversationId}` | messages, notes, state, typing |
  | `user:{userId}` | personal notifications |
  | `admin:platform` | admin console events |

- Every channel is private. The web gets a connection token from `GET /api/v1/realtime/token` and subscription tokens from `POST /api/v1/realtime/subscribe-token`; the API checks membership or impersonation before signing.
- Events are `{ type, at, payload }` discriminated unions (`InboxEvent`, `ConversationEvent`, `UserEvent`, `AdminEvent`). Publish with `RealtimeService.publishInbox/publishConversation/publishUser/publishAdmin`.
- For events tied to a DB write, insert an `outbox_events` row in the **same transaction** (topic `realtime`, destination = channel). The worker `outbox` role relays it. Direct publish is fine for ephemeral events such as typing.
- Clients must treat events as hints and refetch through REST after a failed recovery (`updated_since`).

## 10. Audit logs

- Write `audit_logs` in the same transaction as the change, through `TenantContext.run`. Use `action` in dot.case (`channel.connected`, `member.role_changed`, `order.status_changed`, `admin.impersonation_started`), plus `targetType`, `targetId`, a redacted `diff`, `ip` and `requestId` from `ReqCtx`.
- The runtime role cannot UPDATE or DELETE audit_logs; the migrate script revokes it.
- During impersonation, set `actorType: "platform_admin"` and `impersonationId`.

## 11. Secrets and channel tokens

- Encrypt tokens with `encryptSecret(keyRing, token, channelTokenAad(workspaceId, channelConnectionId))` and store the result in `channel_connections.encrypted_token`. Decrypt with the same AAD. In Nest, inject the key ring as `@Inject(KEY_RING)`.
- Never log tokens. pino redacts common token, password and cookie paths, but do not rely on that.
- Verify Meta webhooks over the **raw body** with `verifyMetaSignature(raw, header, [META_APP_SECRET, META_APP_SECRET_PREVIOUS])`, and signed requests with `parseMetaSignedRequest`.

## 12. Environment variables

- Every variable is documented in `/.env.example` and validated in `packages/shared/src/env.ts`. Each app parses only its own subset: `apiEnvSchema`, `ingestEnvSchema`, `workerEnvSchema` or `dbScriptEnvSchema`.
- Never read `process.env` directly. In the API use `getApiEnv()` or `@Inject(API_ENV)`.
- To add a variable, add it to the right fragment in `env.ts` **and** to `.env.example` with a comment.

## 13. Logging

- Use the pino logger from `createLogger({ service })` (`@Inject(APP_LOGGER)` in the API).
- Request, job and workspace context is added automatically through `runWithLogContext` and `setLogContext`.
- Log objects first, message second: `log.info({ orderId }, "order confirmed")`.
- Mask PII with `maskPii()`.

## 14. Testing

- Use Vitest (`*.test.ts` next to the code), run with `pnpm test`.
- Repository code should get "tenant leak" tests: run with workspace A's context and assert that zero rows from workspace B come back.
