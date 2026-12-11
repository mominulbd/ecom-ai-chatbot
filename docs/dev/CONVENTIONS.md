# Ecom AI Chat (Laravel): engineering conventions

Read this and `docs/architecture/laravel-architecture.md` before you change code. Several agents work in this repo at the same time: **edit only what you own** (section 1). When you need something outside your area, make the smallest additive change and list it in your final report.

## 0. Reference material

- **Legacy Node/TS build** (feature-complete L1, the logic reference): read-only checkout at
  `/private/tmp/claude-501/s/528796251314/scratchpad/legacy` (if missing, use `git show legacy-node-l1:<path>`).
  - Data model: `packages/db/src/schema/*.ts` · business logic: `apps/api/src/modules/<feature>/*.service.ts`
  - Worker flows: `apps/worker/src/**` · AI: `packages/ai/src/**` · Meta adapters: `packages/channels/src/**`
  - React UI that already matched the Figma design: `apps/web/components/**`, `apps/web/app/**`, i18n strings in `apps/web/messages/{bn,en}.json`
  - Port the behaviour and the UI. Do not copy Node-only patterns.
- **Product and research:** `docs/01-product-plan-v2.md`, `docs/research/*.md` (Meta, WhatsApp, Instagram and TikTok API notes, plus the AI engine in 09).
- **Design:** Figma file key `5FCKdVz7FCYwF4648lm4BA`. The page and frame node IDs for every screen are in `docs/design/screens-log.md`; tokens are in `docs/design/design-system.md`.

## 1. Folder ownership

Replace `<Domain>` with your domain in StudlyCase (`Inbox`, `Channels`, `Ai`, `Commerce`, `Workspace`) and `<domain>` with it in lowercase.

| Path | Owner |
|---|---|
| `database/migrations/*` (base schema), `app/Models/*`, `app/Models/Concerns`, `app/Support/**`, `app/Services/Ai/**`, `app/Http/Middleware/*`, `bootstrap/app.php`, `routes/web.php`, `routes/api.php`, `routes/channels.php`, `config/*`, `app/Http/Controllers/Api/V1/Auth/*`, `app/Exceptions` | **backend core** (wave 1) |
| `resources/css/**`, `resources/js/components/ui/**`, `resources/js/components/shell/**`, `resources/js/layouts/**`, `resources/js/lib/**`, `resources/js/hooks/**`, `resources/js/i18n/**`, `resources/js/types/**`, `resources/js/pages/auth/**`, `resources/views/app.blade.php`, `public/fonts` | **frontend core** (wave 1) |
| `app/Actions/<Domain>/`, `app/Http/Controllers/Web/<Domain>/`, `app/Http/Controllers/Api/V1/<Domain>/`, `app/Http/Requests/<Domain>/`, `app/Http/Resources/<Domain>/`, `app/Jobs/<Domain>/`, `app/Events/<Domain>/`, `app/Policies/<Domain>/`, `app/Services/<Domain or vendor>/`, `routes/web/<domain>.php`, `routes/api/v1/<domain>.php`, `resources/js/pages/<domain>/`, `resources/js/components/<domain>/`, `lang/{bn,en}/<domain>.php`, `tests/Feature/<Domain>/`, `database/migrations/*_<domain>_*.php` (new additive migrations) | **that feature agent** (wave 2) |

- In wave 2 the core files belong to nobody: if you must touch one (to add a model relation, a nav item or a shared UI component), make an **additive** edit and say so in your report. Never rename or remove anything another domain uses.
- Route files in `routes/web/*.php` and `routes/api/v1/*.php` are auto-loaded by core. Do not edit `routes/web.php` or `routes/api.php`.
- Sidebar nav items come from `resources/js/components/shell/nav-items.ts`, which every domain may append to.

## 2. Request flow (web + mobile parity, mandatory)

Every feature is exposed **twice** over the same logic:

```php
// app/Actions/Commerce/CreateProduct.php
final class CreateProduct { public function handle(Workspace $ws, User $actor, array $data): Product { … } }

// app/Http/Controllers/Web/Commerce/ProductController.php    → Inertia
public function store(StoreProductRequest $r, CreateProduct $create) {
    $p = $create->handle(CurrentWorkspace::get(), $r->user(), $r->validated());
    return to_route('products.edit', $p)->with('toast', __('commerce.product_saved'));
}
// app/Http/Controllers/Api/V1/Commerce/ProductController.php → JSON
public function store(StoreProductRequest $r, CreateProduct $create) {
    return ProductResource::make($create->handle(CurrentWorkspace::get(), $r->user(), $r->validated()))->response()->setStatusCode(201);
}
```

- **Validation:** `FormRequest` classes only, shared by both controllers.
- **Output:** `JsonResource` classes only. Inertia props use the same resources (`ProductResource::collection($q->cursorPaginate(30))`). Never hand-build arrays for the API.
- **Authorization:** policies (`$this->authorize()` / `Gate`) by workspace role. Agents cannot change workspace settings, billing or team; admins can do everything except delete the workspace or transfer ownership.
- **Routes:** web `routes/web/<domain>.php` inside the group the core loader provides (`auth`, `verified`, `workspace` middleware), with names `<domain>.*`. API `routes/api/v1/<domain>.php` (prefix `/api/v1`, middleware `auth:sanctum`, `workspace`), with names `api.v1.<domain>.*`. RESTful verbs and plural nouns.
- **API lists:** `cursorPaginate()` with a default of 30 and a maximum of 100, via `?per_page`. Filters are query params.
- **Errors:** throw `App\Exceptions\DomainException::make('CODE', 'message', status)`. The handler renders `{message, code, errors?}` for the API and a flash toast for Inertia.
- Document API endpoints with PHPDoc summaries so Scramble produces a usable OpenAPI spec at `/docs/api`.

## 3. Tenancy (non-negotiable)

- Every tenant table has a `workspace_id uuid` FK (cascade delete) and an index starting with `workspace_id`.
- Every tenant model `use BelongsToWorkspace;` (global scope + auto-fill). Never query a tenant model with `withoutGlobalScopes()` outside admin code.
- Get the workspace with `CurrentWorkspace::get()` / `CurrentWorkspace::id()`. Jobs receive `workspaceId` and call `CurrentWorkspace::set()` at the start of `handle()` (use the `InteractsWithWorkspace` job trait from core).
- Route model binding goes through the scope automatically, so a model from another workspace returns 404.

## 4. IDs, time, money, phones

- **Primary keys:** UUID v7 (`HasUuids`) on every table, `users` included. Expose `id` as a string.
- **Time:** `timestamptz` columns, stored in UTC. Resources output ISO-8601 (`->toIso8601String()`). Display in `Asia/Dhaka` (the workspace timezone).
- **Money:** integers in **poisha** (1 BDT = 100 poisha). Columns are `*_minor bigint`. Resources expose `price_minor` as an integer plus `price_formatted` (locale-aware). Use `App\Support\Money` / `resources/js/lib/format.ts` (`formatBDT`, `parseTakaToMinor`).
- **Phones:** E.164 (`+8801XXXXXXXXX`) via `App\Support\Phone::normalizeBd()`.

## 5. i18n

- Bangla (`bn`) is the default; English (`en`) is the toggle. Strings live in `lang/{bn,en}/<domain>.php`. Use `__('domain.key')` in PHP and `t('domain.key')` in React (from `resources/js/i18n`). Never hard-code UI text.
- Digits follow the UI language (bn → ১২৩, en → 123). Use `formatNumber`/`formatBDT`/`formatTime` from `resources/js/lib/format.ts`. Technical IDs and codes stay Latin. Bangla time renders as `৩:১২ PM`.
- Fonts: Noto Sans Bengali (bn) and Inter (en).

## 6. Frontend and Figma (100% match is the acceptance bar)

- Use **only** the design tokens from frontend core (CSS variables named after the Figma variables: `bg/surface` → `var(--bg-surface)`, exposed as Tailwind utilities such as `bg-surface`). No raw hex values and no arbitrary colours.
- Build from the shared UI kit (`resources/js/components/ui`). If a Figma component is missing, add it there (additively) and not inside your domain.
- **Process for every screen:**
  1. Find the frame IDs in `docs/design/screens-log.md`.
  2. Figma MCP: `create_session` (fileKey `5FCKdVz7FCYwF4648lm4BA`), then `get_design_context` and `get_screenshot` for the frame (load the figma-design-to-code skill first, as the Figma server requires).
  3. Build the page and seed data that resembles the frame's content.
  4. Run the app, screenshot your page at the same viewport (chrome-devtools MCP, 1440 wide for desktop, 375 for mobile) and compare it with the Figma screenshot. Iterate until spacing, typography, colours, radii, icons and copy match. Check the Light, Dark and EN variants where Figma has them.
- Every screen needs loading (skeleton), empty and error states as drawn on Figma page 17.
- Pages: `resources/js/pages/<domain>/<name>.tsx`. Use `AppLayout` (merchant) or `AdminLayout` (admin console). Use Wayfinder imports (`@/actions/...`, `@/routes/...`) for URLs; never hard-code paths.
- Icons: `lucide-react`, the set the Figma file uses.

## 7. Queues, events, realtime

- Queues: `webhooks` (Meta ingest), `ai` (reply generation, embeddings), `outbound` (sends to Meta), `media` (downloads, transcription, image processing), `default`.
- Broadcast events implement `ShouldBroadcast`, with `broadcastAs()` dotted names such as `message.created`, `conversation.updated`, `order.created`. Channels:
  - `private-workspace.{workspaceId}`: workspace-wide events (new conversation, order, channel status)
  - `private-conversation.{conversationId}`: messages, typing, notes
  - `private-user.{userId}`: personal notifications
  Authorisation lives in `routes/channels.php` (core). Payloads use the same JsonResources.
- Jobs are idempotent (use unique keys and upserts) and have `tries`/`backoff` set.

## 8. Secrets and channel tokens

Page, IG and WA tokens are stored with the `encrypted` cast and never appear in a resource, log or exception message.

## 9. Testing and checks (run before you report)

- Pest feature tests for every API endpoint and web route you add: happy path, validation, cross-tenant isolation (another workspace's record gives 404) and role denial.
- Use **your own test database** so parallel agents do not collide: `DB_DATABASE=ecom_test_<domain> php artisan test --filter=<Domain>` (databases `ecom_test_{core,front,inbox,channels,ai,commerce,workspace}` already exist with pgvector).
- `vendor/bin/pint --dirty` · `pnpm types:check` · `php artisan route:list` (no errors).
- Do **not** run `pnpm build`; the integrator does that. Do not commit; the integrator commits.
- Do not stop servers or containers you did not start.

## 10. Local environment

- `docker compose up -d`: Postgres :5433 (db `ecom`, user/pass `ecom`), Valkey :6390, Mailpit :1035 (UI :8035), MinIO :9010 (console :9011, bucket `ecom`).
- App: `http://localhost:8000` (`php artisan serve`), Vite dev server for HMR, Reverb :8085, Horizon at `/horizon`. The integrator keeps one shared dev server running. Do not start a second server on the same ports; if you need your own, use port 80xx with your agent's offset.
- Seed logins (`php artisan db:seed`): `owner@demo.test` / `password` (workspace "Demo Fashion BD"), `agent@demo.test` / `password`, `admin@ecomaichat.test` / `password` (platform admin).
