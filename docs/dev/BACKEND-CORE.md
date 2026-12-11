# Backend core: guide for feature agents

What core gives you and how to build on it. Read `docs/dev/CONVENTIONS.md` first; this file only adds the concrete APIs.

## 1. Schema and models

All tables have UUID v7 `id` (`HasUuids`, also `users`), `timestamptz` columns, and money as `*_minor bigint` (poisha). Status/type columns are `varchar` + a PHP backed enum in `app/Enums` (`Enum::values()`, `Enum::rule()`, or `Rule::enum(Enum::class)`). jsonb columns use the `array` cast. Every model extends `App\Models\BaseModel` (`$guarded = ['id']`).

Migrations: `database/migrations/2026_12_11_1000xx_create_{tenancy,channels,inbox,commerce,ai,platform}_tables.php`. Add your own changes as **new additive** migrations named `*_<domain>_*.php`.

**T** = tenant model (`BelongsToWorkspace`: scoped + auto-filled `workspace_id`). **F** = has a factory.

| Area | Model (table) | Key relations / notes |
|---|---|---|
| Tenancy | `User` F | `workspaces()` (BelongsToMany via `Membership`, pivot `->membership`), `memberships()`, `currentWorkspace()`, `devices()`, `roleIn($ws)`, `isMemberOf($ws)`, `isPlatformAdmin()`; `HasApiTokens` |
| | `Workspace` F | `members()`, `memberships()`, `owner()`, `invitations()`, `channels()`, `aiSettings()`, `addMember($user, MemberRole)`, `nextSequence('order')` (1001, 1002, …), `isActive()` |
| | `Membership` (`workspace_user`) | `user()`, `workspace()`, `role` MemberRole, `availability` |
| | `Invitation` T | `inviter()`; `token` = sha256 of the emailed token; `Invitation::findPendingByToken($plain)` |
| | `PlatformAdmin`, `ImpersonationSession`, `AuditLog`, `Device`, `WorkspaceSequence` T | `AuditLog` via `Audit::record()`; `Device.push_token` encrypted |
| Channels | `Channel` T F (legacy `channel_connections`) | `conversations()`, `messages()`, `contactIdentities()`, `comments()`, `whatsappTemplates()`, `connectedBy()`; `access_token` encrypted + hidden; `isLive()` |
| | `WhatsappTemplate` T | `channel()`, `creator()` |
| | `WebhookEvent`, `DataDeletionRequest` | platform tables (no scope) |
| Inbox | `Contact` T F (soft deletes) | `identities()`, `conversations()`, `orders()`, `comments()`; phone E.164 |
| | `ContactIdentity` T | `contact()`, `channel()`, `conversations()` |
| | `Conversation` T F | `contact()`, `contactIdentity()`, `channel()`, `assignee()`, `messages()`, `notes()`, `orders()`, `tags()` (pivot `ConversationTag`, fills `workspace_id`); `windowOpen()` (24 h) |
| | `Message` T F | `conversation()`, `channel()`, `sender()`, `replyTo()`; `content`/`ai_meta` jsonb |
| | `Note` T (soft), `Tag` T, `Comment` T | `Comment`: `channel()`, `contact()`, `privateReplyConversation()` |
| Commerce | `Product` T F (soft) | `variants()`, `images()`, `defaultVariant()`; `embedding` vector(1536) (`App\Casts\Vector`, hidden); factory `->withDefaultVariant($priceMinor)` |
| | `ProductVariant` T F (soft) | `product()`, `images()`; `inStock($qty)` |
| | `ProductImage`, `MediaAsset`, `DeliveryZone` T | |
| | `Order` T F | `contact()`, `conversation()`, `deliveryZone()`, `createdBy()`, `items()`, `events()`; factory takes the number from the sequence |
| | `OrderItem`, `OrderEvent` T | |
| AI | `KnowledgeItem`, `KnowledgeDocument`, `KnowledgeChunk` T | chunk `embedding` vector(1536) with an HNSW cosine index |
| | `AiSetting` T | one row per workspace: `provider` (AiProvider\|null), `model_tier` (small\|standard\|pro), persona, `guardrails` |
| | `Playbook`, `PlaybookRun` T, `UsageCounter` T | |
| | `AiUsageEvent` (legacy `llm_usage`), `ModelPrice` | platform tables; `AiUsageEvent::query()->forWorkspace($ws)` |
| Platform | `FeatureFlag`, `FeatureFlagOverride`, `Tutorial` | no scope |

pgvector: `CREATE EXTENSION vector` + `pg_trgm` in the tenancy migration. For similarity search use raw SQL, e.g. `->orderByRaw('embedding <=> ?::vector', [Vector::literal($vec)])`.

## 2. Tenancy

```php
use App\Support\Tenancy\CurrentWorkspace;

CurrentWorkspace::get();     // Workspace, throws 409 NO_WORKSPACE if none
CurrentWorkspace::id();      // ?string
CurrentWorkspace::role();    // ?MemberRole of the acting user
CurrentWorkspace::runAs($ws, fn (Workspace $ws) => ...);   // switch temporarily, then restore
CurrentWorkspace::bypass(fn () => ...);                     // no tenant scope inside (admin/platform code only)
```

- Tenant queries **fail closed**: with no workspace set (console, webhooks, tests) a tenant query returns nothing. Use `runAs()` (or `Model::query()->forWorkspace($ws)` in admin code).
- Creating a tenant model without a workspace, or for a different workspace than the current one, throws `LogicException`.
- Web/API routes in `routes/web/*.php` and `routes/api/v1/*.php` already run inside the `workspace` middleware, which runs **before** route model binding: `{product}` from another workspace gives 404 automatically.
- API clients select the workspace with the `X-Workspace-Id` header (fallback: the user's current one). Not a member: 403 `WORKSPACE_FORBIDDEN`. No workspace: API 409 `NO_WORKSPACE`, web redirect to `onboarding`. Suspended: 403 `WORKSPACE_SUSPENDED`.
- **Jobs:** `use Queueable, InteractsWithWorkspace;`, set `$this->workspaceId` (or `->forWorkspace($ws)`) in the constructor. The job middleware runs `handle()` inside that workspace. If your job defines `middleware()`, merge `$this->workspaceMiddleware()`.
- **Authorization gates** (default to the current workspace, or pass one): `manage-workspace` and `manage-team` (owner, admin), `owner-workspace` (owner), `access-workspace` (any member), `platform-admin`. In policies use `$user->roleIn($ws)` / `CurrentWorkspace::role()` and `MemberRole::canManageWorkspace()`.
- **Admin console:** `routes/admin/*.php` (prefix `admin`, names `admin.`, middleware `auth, verified, platform.admin`). The scope is bypassed for the whole request.

## 3. Writing a feature (Action → Request → Resource → routes)

```php
// app/Actions/Commerce/CreateProduct.php
final class CreateProduct
{
    public function handle(Workspace $ws, User $actor, array $data): Product
    {
        return DB::transaction(function () use ($data) {
            $product = Product::query()->create(Arr::except($data, 'variants'));   // workspace_id auto-filled
            // ...
            Audit::record('product.created', $product);
            return $product;
        });
    }
}

// app/Http/Requests/Commerce/StoreProductRequest.php
class StoreProductRequest extends FormRequest
{
    public function authorize(): bool { return $this->user()->can('manage-workspace'); }
    public function rules(): array { return ['name' => ['required', 'string', 'max:255'], 'status' => [Rule::enum(ProductStatus::class)]]; }
}

// app/Http/Resources/Commerce/ProductResource.php: ids as strings, dates ->toIso8601String(), money as *_minor + *_formatted (Money::format)

// routes/api/v1/commerce.php  (already inside prefix /api/v1, names api.v1., auth:sanctum + workspace)
Route::apiResource('products', Api\V1\Commerce\ProductController::class)->names('commerce.products');
// routes/web/commerce.php     (already inside auth + verified + workspace)
Route::resource('products', Web\Commerce\ProductController::class)->names('commerce.products');
```

- Errors: `throw DomainException::make('ORDER_ALREADY_SHIPPED', __('commerce.order_shipped'), 409);`. The API renders `{message, code, errors?}`; Inertia mutations redirect back with `flash.toast = {type: 'error', message, code}` (and `errors` as validation errors). Built-in codes: `VALIDATION_FAILED` 422, `UNAUTHENTICATED` 401, `FORBIDDEN` 403, `NOT_FOUND` 404, `RATE_LIMITED` 429, `METHOD_NOT_ALLOWED`, `CONFLICT`, `SERVER_ERROR`.
- Success toasts: `->with('toast', __('commerce.product_saved'))` (string = success) or `->with('toast', ['type' => 'info', 'message' => …])`.
- Lists: `Resource::collection($q->cursorPaginate(min((int) $r->query('per_page', 30), 100)))`.
- API docs: add a PHPDoc summary on each controller method and `@tags Commerce` on the class; Scramble serves `/docs/api` (only `api/v1/*`, bearer auth).

## 4. Shared Inertia props (`HandleInertiaRequests`)

`name`, `locale` (`bn`|`en`), `auth.user` (UserResource), `workspace` (WorkspaceResource with `role`, or null), `workspaces` (list with `role`, for the switcher), `features` (`{flagKey: bool}`), `flash.toast` (`{type, message, code?}` or null), `reverb` (`{key, host, port, scheme}`), `sidebarOpen`.

Core routes: `POST /locale` (`locale.update`, body `{locale}`), `POST /workspaces/{workspace}/switch` (`workspaces.switch`), `GET /onboarding` (`onboarding`, placeholder page `workspace/onboarding`), `GET /auth/google/redirect|callback`. `dashboard` is defined in `routes/web/workspace.php` (the workspace agent owns it).

## 5. Mobile API (core endpoints)

| Method | Path | Notes |
|---|---|---|
| POST | `/api/v1/auth/register` | name, email, password, password_confirmation, locale?, device_name?, invite_token? → 201 `{token, token_type, user}` |
| POST | `/api/v1/auth/login` | email, password, device_name? → `{token, token_type, user}` (user.workspaces with role). 5/min per email+IP. 422 `INVALID_CREDENTIALS` |
| POST | `/api/v1/auth/google` | id_token (Google Sign-In) → same shape. 401 `INVALID_GOOGLE_TOKEN`. Needs `GOOGLE_CLIENT_ID` / `GOOGLE_ALLOWED_CLIENT_IDS` |
| POST | `/api/v1/auth/forgot-password` | always 200 |
| POST | `/api/v1/auth/logout` | revokes the current token |
| GET/PATCH | `/api/v1/auth/me` | `{data: UserResource}`; PATCH name/locale |
| POST/DELETE | `/api/v1/devices`, `/api/v1/devices/{id}` | push tokens (idempotent per token) |
| POST | `/api/v1/broadcasting/auth` | private channel auth with the bearer token |

Tests: `$this->apiAsMember(MemberRole::Agent)` (Sanctum + `X-Workspace-Id`), `$this->actingAsMember()`, `$this->member()`, `$this->inWorkspace($ws, fn () => …)` from `tests/TestCase.php`. Run with `DB_DATABASE=ecom_test_<domain> php artisan test --filter=<Domain>`. Create your fixtures **before** the first HTTP call in a test: the request sets the current workspace, and later factory calls for another workspace would throw. Tenant factories use the current workspace or create a new one; pass `->for($workspace)` to target one.

## 6. Realtime

Channels in `routes/channels.php`: `workspace.{workspaceId}` (members), `conversation.{conversationId}` (members of the conversation's workspace), `user.{userId}` (self). Events implement `ShouldBroadcast`, `broadcastOn()` → `new PrivateChannel('conversation.'.$id)`, `broadcastAs()` → `'message.created'`, payload from your JsonResource. `User::receivesBroadcastNotificationsOn()` = `user.{id}`. Reverb listens on :8085.

Queues (Horizon supervisors): `webhooks`, `ai`, `outbound`, `media` + `default`. Use `->onQueue('ai')` etc.; set `$tries` / `$backoff` on every job.

## 7. AI gateway (`App\Services\Ai\AiGateway`)

```php
$ai = app(AiGateway::class);

$r = $ai->text('প্রশ্ন', system: $persona, tools: [$tool], tier: ModelTier::Standard, purpose: 'reply',
    context: new AiCallContext(conversationId: $c->id, messageId: $m->id, isReply: true));
$r->text; $r->provider; $r->model; $r->usage; $r->costUsdMicros; $r->toolCalls; $r->response; $r->failovers;

$r = $ai->text([['role' => 'user', 'content' => '…'], ['role' => 'assistant', 'content' => '…'], ['role' => 'user', 'content' => '…']], system: $persona);
$s = $ai->structured($prompt, fn (JsonSchema $schema) => ['intent' => $schema->string()->enum(['order', 'faq'])->required()], purpose: 'classify');
$s->structured; // array

$e = $ai->embed(['text a', 'text b']);   // $e->vectors (1536 dims each), $e->model → store in embedding_model
$t = $ai->transcribe('/abs/path/voice.ogg', language: 'bn');   // or an UploadedFile
```

- Tools are `Laravel\Ai\Contracts\Tool` classes (see `vendor/laravel/ai/src/Tools`). Message history may also be `Laravel\Ai\Messages\*` objects.
- Provider order: `AiCallContext::$provider` (pinned, no fallback) → workspace `ai_settings.provider` → `AI_PROVIDER_ORDER`. Providers without a key are skipped; any exception moves to the next provider. When nothing works: `App\Services\Ai\AiUnavailable` (catch it → polite fallback + hand-off `ai_unavailable`).
- Models per tier: `config/ai-models.php` (override with `AI_MODEL_<PROVIDER>_<TIER>`). Prices: `model_prices` rows override `config('ai-models.prices')`.
- Every attempt writes `ai_usage_events` (also failures, `success = false`) and bumps `usage_counters` (`llm_cost_usd_micros`, `ai_replies` when `isReply`).
- Tests: set keys (`config(['ai.providers.openai.key' => 'test'])`) and fake: `AnonymousAgent::fake([...])` for `text()`, `StructuredAnonymousAgent::fake([[...]])` for `structured()`, `Embeddings::fake()`, `Transcription::fake([...])`. A fake closure receives `($prompt, $attachments, $provider, $model)`; throw inside it to simulate an outage. See `tests/Feature/Core/AiGatewayTest.php`.

## 8. Helpers (`app/Support`)

- `Money::format(125000, 'bn')` → `৳১,২৫০`; `Money::parse('৳১,২৫০ টাকা')` → `125000` (null if invalid); `Money::groupLakh()`.
- `Phone::normalizeBd('01712-345678')` → `+8801712345678` (null if invalid); `Phone::toLocal()`, `Phone::isValidBd()`.
- `BanglaDigits::toBangla()`, `::toLatin()`, `::localize($value, $locale)`.
- `Audit::record('order.status_changed', $order, ['from' => 'draft', 'to' => 'confirmed'], reason: null)`: secrets in meta are redacted; the actor, IP and workspace are filled in automatically.
- `Features::enabled('ai.voice_notes')`, `Features::forWorkspace($ws)`, `Features::flush()` after changes.
- `PendingInvitation::pull()`: the invitation whose token was stored at `/register?invite=…` or `/login?invite=…`, or sent as `invite_token` on register (workspace feature accepts it).
- `App\Casts\Vector`, `Vector::literal($floats)` for pgvector.

## 9. Seeding

`php artisan migrate:fresh --seed` creates `admin@ecomaichat.test` (platform admin), `owner@demo.test` (owner) and `agent@demo.test` (agent), password `password`, and the workspace "Demo Fashion BD" (`demo-fashion-bd`, bn, Asia/Dhaka). Then every `database/seeders/Domain/*Seeder.php` runs in alphabetical order **inside the demo workspace context**, so `Product::query()->create([...])` and tenant factories fill `workspace_id` without extra work. Use `DatabaseSeeder::DEMO_SLUG` or `CurrentWorkspace::get()` to reach the workspace. Seeders must be idempotent (`updateOrCreate`).
