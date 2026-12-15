<?php

declare(strict_types=1);

use App\Enums\PlatformRole;
use App\Models\AuditLog;
use App\Models\PlatformAdmin;
use App\Models\PlatformIncident;
use App\Models\User;
use App\Services\Platform\HealthHistory;
use App\Services\Platform\Incident;
use App\Services\Platform\SchedulerHeartbeat;
use App\Services\Platform\SystemHealth;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use Inertia\Testing\AssertableInertia as Assert;

function system_health_admin(): User
{
    $user = User::factory()->platformAdmin()->create();
    PlatformAdmin::query()->create(['user_id' => $user->id, 'role' => PlatformRole::SuperAdmin]);

    return $user;
}

function system_health_audits(string $action): int
{
    return CurrentWorkspace::bypass(fn () => AuditLog::query()->where('action', $action)->count());
}

/**
 * @return array<string, mixed>
 */
function incident_payload(array $overrides = []): array
{
    return [
        'title' => 'Meta Graph API degraded (Instagram & Messenger sends)',
        'message_en' => 'Instagram and Messenger replies may be delayed. No action needed.',
        'message_bn' => 'ইনস্টাগ্রাম ও মেসেঞ্জারের উত্তর পাঠাতে দেরি হতে পারে।',
        'severity' => 'major',
        'show_banner' => true,
        ...$overrides,
    ];
}

beforeEach(function (): void {
    Http::fake(['ssr-ok.test/*' => Http::response('', 200), 'ssr-down.test/*' => Http::response('', 500)]);
    config(['inertia.ssr.enabled' => true, 'inertia.ssr.url' => 'http://ssr-ok.test', 'ai.providers.openai.key' => 'sk-test', 'ai.providers.anthropic.key' => 'sk-ant-test', 'ai-models.order' => ['openai', 'anthropic']]);
    SystemHealth::flush();
    Incident::flush();
});

it('forbids system health to non-admins', function (): void {
    $this->actingAsMember();

    $this->get('/admin/system')->assertForbidden();
    $this->post(route('admin.system.refresh'))->assertForbidden();
    $this->post(route('admin.system.incidents.store'), incident_payload())->assertForbidden();

    $incident = PlatformIncident::query()->create([
        'number' => 1, 'title' => 'X', 'message_en' => 'x', 'message_bn' => 'x', 'severity' => 'minor',
    ]);
    $this->patch(route('admin.system.incidents.update', $incident), ['title' => 'Y'])->assertForbidden();
    $this->post(route('admin.system.incidents.updates.store', $incident), ['body' => 'Hi'])->assertForbidden();
    $this->put(route('admin.system.incidents.banner', $incident), ['show_banner' => false])->assertForbidden();
    $this->post(route('admin.system.incidents.resolve', $incident))->assertForbidden();

    expect($incident->refresh()->status)->toBe('active');
});

it('renders every health check, queue, provider and dependency', function (): void {
    $this->actingAs(system_health_admin());
    Cache::forever(SchedulerHeartbeat::KEY, now()->subSeconds(20)->getTimestamp());

    $now = now();
    foreach ([[true, 1200], [true, 2400], [false, null]] as [$ok, $latency]) {
        DB::table('ai_usage_events')->insert([
            'id' => (string) Str::uuid7(), 'purpose' => 'reply', 'operation' => 'text', 'provider' => 'openai',
            'model' => 'gpt-test', 'latency_ms' => $latency, 'success' => $ok, 'is_reply' => true, 'created_at' => $now,
        ]);
    }
    DB::table('ai_usage_events')->insert([
        'id' => (string) Str::uuid7(), 'purpose' => 'reply', 'operation' => 'text', 'provider' => 'anthropic',
        'model' => 'claude-test', 'latency_ms' => 3000, 'success' => true, 'is_reply' => true, 'created_at' => $now,
    ]);
    DB::table('failed_jobs')->insert([
        'uuid' => (string) Str::uuid(), 'connection' => 'redis', 'queue' => 'outbound', 'payload' => '{}',
        'exception' => 'Boom', 'failed_at' => $now->subMinutes(10),
    ]);

    $this->get(route('admin.system.index'))->assertOk()->assertInertia(fn (Assert $p) => $p
        ->component('admin/system/index')
        ->has('health.services', count(SystemHealth::SERVICES))
        ->where('health.services', fn ($services) => collect($services)->pluck('key')->all() === array_keys(SystemHealth::SERVICES)
            && collect($services)->every(fn ($s) => in_array($s['status'], ['healthy', 'degraded', 'broken', 'unknown'], true)
                && array_key_exists('uptime_30d', $s) && is_array($s['spark'])))
        ->where('health.services.0.key', 'web')
        ->where('health.services.0.status', 'healthy')
        ->where('health.services.4.key', 'database')
        ->where('health.services.4.status', 'healthy')
        ->where('health.services.7.key', 'scheduler')
        ->where('health.services.7.status', 'healthy')
        ->where('health.services.9.key', 'ssr')
        ->has('health.queues', 5)
        ->where('health.queues.2.name', 'outbound')
        ->where('health.queues.2.failed_1h', 1)
        ->where('health.queues.2.failed_24h', 1)
        ->where('health.providers.0.key', 'openai')
        ->where('health.providers.0.primary', true)
        ->where('health.providers.0.calls_1h', 3)
        ->where('health.providers.0.error_rate', 33.3)
        ->where('health.fallback.active', true)
        ->where('health.fallback.provider', 'Anthropic')
        ->where('health.dependencies', fn ($deps) => collect($deps)->pluck('key')->intersect(['meta_graph', 'whatsapp', 'tiktok', 'llm_openai', 'llm_anthropic', 'bkash', 'sslcommerz'])->count() === 7)
        ->has('history.days', 90)
        ->where('incident', null)
        ->has('links.horizon')
        ->has('counters.admin_channels'));
});

it('marks a missing scheduler heartbeat and an unreachable SSR server', function (): void {
    config(['inertia.ssr.url' => 'http://ssr-down.test']);
    $this->actingAs(system_health_admin());

    $snapshot = app(SystemHealth::class)->snapshot(refresh: true);
    $byKey = collect($snapshot['services'])->keyBy('key');

    expect($byKey['scheduler']['status'])->toBe('unknown')
        ->and($byKey['ssr']['status'])->toBe('degraded')
        ->and($byKey['ai_replies']['status'])->toBe('unknown');
});

it('caches the snapshot for 30 seconds and re-runs on refresh', function (): void {
    $this->actingAs(system_health_admin());
    $health = app(SystemHealth::class);

    $first = $health->snapshot();
    $this->travel(5)->seconds();
    expect($health->snapshot()['checked_at'])->toBe($first['checked_at']);

    $this->post(route('admin.system.refresh'))->assertRedirect()->assertSessionHas('toast');
    expect(Cache::get(SystemHealth::CACHE_KEY)['checked_at'])->not->toBe($first['checked_at']);
});

it('records a scheduler heartbeat and daily health samples', function (): void {
    app(SchedulerHeartbeat::class)();
    app(SchedulerHeartbeat::class)();

    expect(Cache::get(SchedulerHeartbeat::KEY))->toBeInt()
        ->and(DB::table('system_health_daily')->count())->toBe(count(SystemHealth::SERVICES))
        ->and((int) DB::table('system_health_daily')->where('service', 'database')->value('samples'))->toBe(2);

    $history = app(HealthHistory::class);
    expect($history->uptime()['database'])->toBe(100.0)
        ->and($history->days()['days'])->toHaveCount(90)
        ->and(end($history->days()['days'])['state'])->not->toBe('none')
        ->and($history->series()['database'] ?? [])->toHaveCount(2);
});

it('declares, updates, toggles the banner, posts and resolves an incident with audit entries', function (): void {
    $admin = system_health_admin();
    $this->actingAs($admin);

    $this->post(route('admin.system.incidents.store'), incident_payload(['reason' => 'Meta status page red']))
        ->assertRedirect(route('admin.system.index'))->assertSessionHas('toast');

    $incident = PlatformIncident::query()->sole();
    expect($incident->code())->toBe('INC-0001')
        ->and($incident->status)->toBe('active')
        ->and($incident->declared_by)->toBe($admin->id)
        ->and(system_health_audits('system.incident.declared'))->toBe(1)
        ->and(CurrentWorkspace::bypass(fn () => AuditLog::query()->where('action', 'system.incident.declared')->value('reason')))->toBe('Meta status page red');

    // Tenant-facing banner payload (EN + BN).
    expect(Incident::banner('bn'))->toMatchArray(['code' => 'INC-0001', 'severity' => 'major', 'message' => incident_payload()['message_bn']])
        ->and(Incident::banner('en')['message'])->toBe(incident_payload()['message_en']);

    // Only one active incident at a time.
    $this->post(route('admin.system.incidents.store'), incident_payload(['title' => 'Another']));
    expect(PlatformIncident::query()->count())->toBe(1);

    $this->patch(route('admin.system.incidents.update', $incident), ['severity' => 'critical', 'reason' => 'Sends failing'])
        ->assertRedirect()->assertSessionHas('toast');
    expect($incident->refresh()->severity->value)->toBe('critical')
        ->and(system_health_audits('system.incident.updated'))->toBe(1)
        ->and(Incident::banner()['severity'])->toBe('critical');

    $this->post(route('admin.system.incidents.updates.store', $incident), ['body' => 'Root cause: Graph API 5xx on /messages.'])
        ->assertRedirect();
    expect(system_health_audits('system.incident.update_posted'))->toBe(1);

    $this->put(route('admin.system.incidents.banner', $incident), ['show_banner' => false])->assertRedirect();
    expect($incident->refresh()->show_banner)->toBeFalse()
        ->and(system_health_audits('system.incident.banner_off'))->toBe(1)
        ->and(Incident::banner())->toBeNull()
        ->and(Incident::current()?->id)->toBe($incident->id);

    $this->get(route('admin.system.index'))->assertOk()->assertInertia(fn (Assert $p) => $p
        ->where('incident.code', 'INC-0001')
        ->where('incident.show_banner', false)
        ->where('incident.updates.0.body', 'Tenant banner hidden.')
        ->has('incident.updates', 5));

    $this->post(route('admin.system.incidents.resolve', $incident), ['note' => 'Meta recovered; queues drained.'])
        ->assertRedirect()->assertSessionHas('toast');
    expect($incident->refresh()->status)->toBe('resolved')
        ->and($incident->resolved_by)->toBe($admin->id)
        ->and(system_health_audits('system.incident.resolved'))->toBe(1)
        ->and(Incident::current())->toBeNull();

    // A resolved incident cannot be changed; a new one can be declared.
    $this->post(route('admin.system.incidents.updates.store', $incident), ['body' => 'Late']);
    expect($incident->updates()->where('body', 'Late')->exists())->toBeFalse();

    $this->post(route('admin.system.incidents.store'), incident_payload(['severity' => 'minor']))->assertRedirect();
    expect(PlatformIncident::query()->active()->sole()->code())->toBe('INC-0002');

    $this->get(route('admin.system.index'))->assertInertia(fn (Assert $p) => $p
        ->where('incident.code', 'INC-0002')->has('recent_incidents', 1));
});

it('validates incident input', function (): void {
    $this->actingAs(system_health_admin());

    $this->post(route('admin.system.incidents.store'), incident_payload(['message_bn' => '', 'severity' => 'apocalyptic']))
        ->assertSessionHasErrors(['message_bn', 'severity']);

    $incident = PlatformIncident::query()->create([
        'number' => 7, 'title' => 'X', 'message_en' => 'x', 'message_bn' => 'x', 'severity' => 'minor',
    ]);
    $this->post(route('admin.system.incidents.updates.store', $incident), ['body' => ''])->assertSessionHasErrors('body');
    $this->put(route('admin.system.incidents.banner', $incident), [])->assertSessionHasErrors('show_banner');

    expect(PlatformIncident::query()->count())->toBe(1);
});
