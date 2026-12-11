<?php

declare(strict_types=1);

use App\Actions\Analytics\RollupDailyMetrics;
use App\Enums\ChannelType;
use App\Enums\ConversationStatus;
use App\Enums\MemberRole;
use App\Enums\OrderStatus;
use App\Enums\SenderType;
use App\Models\Channel;
use App\Models\Conversation;
use App\Models\Message;
use App\Models\Order;
use App\Models\User;
use App\Models\Workspace;
use App\Services\Analytics\DailyMetrics;
use App\Services\Analytics\Period;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Inertia\Testing\AssertableInertia as Assert;

/*
| Fixture (all times Asia/Dhaka, "now" = 2026-12-10 12:00):
|   A  Messenger, opened 09 Dec 00:30 (= 08 Dec 18:30 UTC), AI replies after 30s, closed by AI.
|   B  WhatsApp, opened 09 Dec 15:00, hand-off (customer asked for a person) after 60s, agent replies 120s later,
|      closed; one confirmed ৳1,500 order.
|   C  Messenger, opened 08 Dec 23:59 (local 8 Dec, still open).
|   Another workspace has a conversation + order on 09 Dec that must never be counted.
*/

function dhaka(string $local): CarbonImmutable
{
    return CarbonImmutable::parse($local, 'Asia/Dhaka')->utc();
}

/** @return array{messenger: Channel, whatsapp: Channel} */
function analytics_fixture(Workspace $ws, ?User $agent = null): array
{
    return test()->inWorkspace($ws, function () use ($ws, $agent): array {
        $messenger = Channel::factory()->create(['workspace_id' => $ws->id, 'type' => ChannelType::Messenger]);
        $whatsapp = Channel::factory()->create(['workspace_id' => $ws->id, 'type' => ChannelType::Whatsapp]);

        $a = Conversation::factory()->create([
            'workspace_id' => $ws->id, 'channel_id' => $messenger->id, 'status' => ConversationStatus::Closed,
            'created_at' => dhaka('2026-12-09 00:30'), 'closed_at' => dhaka('2026-12-09 00:40'),
        ]);
        Message::factory()->create(['conversation_id' => $a->id, 'workspace_id' => $ws->id, 'sent_at' => dhaka('2026-12-09 00:30'), 'created_at' => dhaka('2026-12-09 00:30')]);
        Message::factory()->outbound(SenderType::Ai)->create(['conversation_id' => $a->id, 'workspace_id' => $ws->id, 'sent_at' => dhaka('2026-12-09 00:30:30'), 'created_at' => dhaka('2026-12-09 00:30:30')]);

        $b = Conversation::factory()->create([
            'workspace_id' => $ws->id, 'channel_id' => $whatsapp->id, 'status' => ConversationStatus::Closed,
            'handoff_reason' => 'explicit_human_request', 'handoff_at' => dhaka('2026-12-09 15:01'),
            'assignee_user_id' => $agent?->id,
            'created_at' => dhaka('2026-12-09 15:00'), 'closed_at' => dhaka('2026-12-09 15:30'),
        ]);
        Message::factory()->create(['conversation_id' => $b->id, 'workspace_id' => $ws->id, 'sent_at' => dhaka('2026-12-09 15:00'), 'created_at' => dhaka('2026-12-09 15:00')]);
        Message::factory()->outbound(SenderType::Agent)->create(['conversation_id' => $b->id, 'workspace_id' => $ws->id, 'sender_user_id' => $agent?->id, 'sent_at' => dhaka('2026-12-09 15:03'), 'created_at' => dhaka('2026-12-09 15:03')]);
        Order::factory()->create([
            'workspace_id' => $ws->id, 'conversation_id' => $b->id, 'status' => OrderStatus::Confirmed, 'source' => 'whatsapp',
            'subtotal_minor' => 140000, 'delivery_charge_minor' => 10000, 'total_minor' => 150000, 'created_at' => dhaka('2026-12-09 15:20'),
        ]);

        $c = Conversation::factory()->create(['workspace_id' => $ws->id, 'channel_id' => $messenger->id, 'created_at' => dhaka('2026-12-08 23:59')]);
        Message::factory()->create(['conversation_id' => $c->id, 'workspace_id' => $ws->id, 'sent_at' => dhaka('2026-12-08 23:59'), 'created_at' => dhaka('2026-12-08 23:59')]);

        return ['messenger' => $messenger, 'whatsapp' => $whatsapp];
    });
}

function other_workspace_noise(): Workspace
{
    $other = Workspace::factory()->create(['timezone' => 'Asia/Dhaka']);

    test()->inWorkspace($other, function () use ($other): void {
        $conv = Conversation::factory()->create(['workspace_id' => $other->id, 'created_at' => dhaka('2026-12-09 10:00')]);
        Message::factory()->create(['conversation_id' => $conv->id, 'workspace_id' => $other->id, 'sent_at' => dhaka('2026-12-09 10:00')]);
        Order::factory()->create(['workspace_id' => $other->id, 'conversation_id' => $conv->id, 'total_minor' => 999900, 'created_at' => dhaka('2026-12-09 10:05')]);
    });

    return $other;
}

beforeEach(function (): void {
    $this->travelTo(dhaka('2026-12-10 12:00'));
});

it('buckets by Asia/Dhaka days, not UTC days', function (): void {
    $ws = Workspace::factory()->create(['timezone' => 'Asia/Dhaka']);
    analytics_fixture($ws);

    $rows = app(DailyMetrics::class)->compute($ws->id, CarbonImmutable::parse('2026-12-08'), CarbonImmutable::parse('2026-12-09'), 'Asia/Dhaka');
    $count = fn (string $day): int => array_sum(array_map(fn (array $m): int => $m['conversations'] ?? 0, $rows[$day] ?? []));

    // A was opened 08 Dec 18:30 UTC but 09 Dec 00:30 in Dhaka.
    expect($count('2026-12-08'))->toBe(1)
        ->and($count('2026-12-09'))->toBe(2)
        ->and($rows['2026-12-09']['whatsapp']['orders'] ?? 0)->toBe(1);
});

it('computes the overview metrics from fixtures', function (): void {
    [, $ws] = $this->actingAsMember(MemberRole::Owner, Workspace::factory()->create(['timezone' => 'Asia/Dhaka']));
    analytics_fixture($ws);
    other_workspace_noise();

    $this->getJson('/api/v1/analytics/overview?from=2026-12-09&to=2026-12-09', ['X-Workspace-Id' => $ws->id])
        ->assertOk();

    $res = $this->withHeader('X-Workspace-Id', $ws->id)->getJson('/api/v1/analytics/overview?from=2026-12-09&to=2026-12-09&compare=1')->assertOk();
    $k = $res->json('data.kpis');

    expect($k['conversations']['value'])->toBe(2)
        ->and((float) $k['ai_resolution']['value'])->toBe(50.0)
        ->and($k['chat_orders']['value'])->toBe(1)
        ->and($k['chat_revenue']['value'])->toBe(150000)
        ->and($k['human_handled']['value'])->toBe(1)
        ->and((float) $k['human_handled']['meta']['handoff_rate'])->toBe(50.0)
        ->and($k['conversations']['previous'])->toBe(1); // C on 08 Dec

    expect($res->json('period.from'))->toBe('2026-12-09')
        ->and($res->json('period.previous.from'))->toBe('2026-12-08');
});

it('filters by channel', function (): void {
    [, $ws] = $this->apiAsMember(MemberRole::Owner, Workspace::factory()->create(['timezone' => 'Asia/Dhaka']));
    analytics_fixture($ws);

    $k = $this->getJson('/api/v1/analytics/overview?from=2026-12-09&to=2026-12-09&channels=whatsapp')->assertOk()->json('data.kpis');

    expect($k['conversations']['value'])->toBe(1)
        ->and($k['chat_orders']['value'])->toBe(1);
});

it('rolls up finished days, matches the live numbers and is idempotent', function (): void {
    $ws = Workspace::factory()->create(['timezone' => 'Asia/Dhaka']);
    analytics_fixture($ws);
    other_workspace_noise();

    $live = app(DailyMetrics::class)->series($ws->id, Period::fromInput(['from' => '2026-12-08', 'to' => '2026-12-10'], 'Asia/Dhaka'));

    app(RollupDailyMetrics::class)->handle($ws, 5);
    app(RollupDailyMetrics::class)->handle($ws, 5);

    $rows = DB::table('analytics_daily_metrics')->where('workspace_id', $ws->id);
    expect((clone $rows)->where('metric', '_rolled')->count())->toBe(5)
        ->and((clone $rows)->where('day', '2026-12-10')->count())->toBe(0) // today is never rolled
        ->and((clone $rows)->where('metric', 'conversations')->where('day', '2026-12-09')->sum('value'))->toEqual(2);

    $rolled = app(DailyMetrics::class)->series($ws->id, Period::fromInput(['from' => '2026-12-08', 'to' => '2026-12-10'], 'Asia/Dhaka'));
    expect(DailyMetrics::sum($rolled, 'conversations', []))->toBe(DailyMetrics::sum($live, 'conversations', []))
        ->and(DailyMetrics::sum($rolled, 'revenue_minor', []))->toBe(150000);

    $this->artisan('analytics:rollup', ['--days' => 30, '--workspace' => $ws->id])->assertSuccessful();
});

it('serves every section over the API with the period shape', function (string $section): void {
    [, $ws] = $this->apiAsMember(MemberRole::Owner, Workspace::factory()->create(['timezone' => 'Asia/Dhaka']));
    analytics_fixture($ws);

    $this->getJson("/api/v1/analytics/{$section}?preset=7d")
        ->assertOk()
        ->assertJsonPath('section', $section)
        ->assertJsonPath('period.preset', '7d')
        ->assertJsonPath('period.from', '2026-12-04')
        ->assertJsonPath('period.to', '2026-12-10')
        ->assertJsonStructure(['section', 'period', 'locked', 'data' => ['kpis'], 'generated_at']);
})->with(['overview', 'conversations', 'ai', 'sales', 'team', 'cost']);

it('measures team first response from the hand-off', function (): void {
    [$owner, $ws] = $this->apiAsMember(MemberRole::Owner, Workspace::factory()->create(['timezone' => 'Asia/Dhaka']));
    analytics_fixture($ws, $owner);

    $data = $this->getJson('/api/v1/analytics/team?from=2026-12-09&to=2026-12-09')->assertOk()->json('data');

    expect($data['kpis']['first_response']['value'])->toEqual(120)
        ->and($data['agents'][0]['user_id'])->toBe($owner->id)
        ->and($data['agents'][0]['chats'])->toBe(1);
});

it('validates the period filters', function (array $query): void {
    $this->apiAsMember(MemberRole::Owner, Workspace::factory()->create());

    $this->getJson('/api/v1/analytics/overview?'.http_build_query($query))->assertUnprocessable();
})->with([
    'unknown preset' => [['preset' => 'yesterday']],
    'unknown channel' => [['channels' => 'telegram']],
    'reversed range' => [['from' => '2026-12-09', 'to' => '2026-12-01']],
    'range too long' => [['from' => '2025-01-01', 'to' => '2026-12-01']],
    'bad date' => [['from' => '09/12/2026', 'to' => '2026-12-10']],
]);

it('denies agents on web and API', function (): void {
    $ws = Workspace::factory()->create();
    [$agent] = $this->actingAsMember(MemberRole::Agent, $ws);

    $this->get('/analytics')->assertForbidden();
    $this->get('/analytics/export?report=daily')->assertForbidden();
    $this->withHeader('X-Workspace-Id', $ws->id)->getJson('/api/v1/analytics/overview')->assertForbidden();
});

it('does not leak another workspace', function (): void {
    [, $mine] = $this->apiAsMember(MemberRole::Owner, Workspace::factory()->create(['timezone' => 'Asia/Dhaka']));
    $other = other_workspace_noise();

    $this->withHeader('X-Workspace-Id', $other->id)->getJson('/api/v1/analytics/overview')->assertForbidden();

    $k = $this->withHeader('X-Workspace-Id', $mine->id)->getJson('/api/v1/analytics/overview?from=2026-12-09&to=2026-12-09')->assertOk()->json('data.kpis');
    expect($k['conversations']['value'])->toBe(0)
        ->and($k['chat_revenue']['value'])->toBe(0);
});

it('renders the Inertia page with a deferred report', function (): void {
    [, $ws] = $this->actingAsMember(MemberRole::Owner, Workspace::factory()->create(['timezone' => 'Asia/Dhaka']));

    $this->get('/analytics/sales?preset=7d&compare=1&channels=messenger,whatsapp')
        ->assertOk()
        ->assertInertia(fn (Assert $p) => $p->component('analytics/index')
            ->where('section', 'sales')
            ->where('filters.preset', '7d')
            ->where('filters.compare', true)
            ->where('filters.channels', ['messenger', 'whatsapp'])
            ->missing('report')
            ->loadDeferredProps(fn (Assert $r) => $r->where('report.section', 'sales')->has('report.data.kpis.revenue')));

    $this->get('/analytics/bogus')->assertNotFound();
});

it('exports CSV with a BOM and Dhaka days', function (): void {
    [, $ws] = $this->actingAsMember(MemberRole::Owner, Workspace::factory()->create(['timezone' => 'Asia/Dhaka']));
    analytics_fixture($ws);

    $res = $this->get('/analytics/export?report=daily&from=2026-12-08&to=2026-12-09')->assertOk();
    $csv = $res->streamedContent();

    expect($res->headers->get('content-type'))->toContain('text/csv')
        ->and($res->headers->get('content-disposition'))->toContain('analytics-daily-20261208_20261209.csv')
        ->and(str_starts_with($csv, "\xEF\xBB\xBF"))->toBeTrue();

    $lines = array_map('str_getcsv', array_filter(explode("\n", substr($csv, 3))));
    expect($lines[0][0])->toBe('date')
        ->and($lines[1])->toMatchArray([0 => '2026-12-08', 1 => '1'])
        ->and($lines[2])->toMatchArray([0 => '2026-12-09', 1 => '2', 5 => '1', 6 => '1500']);

    foreach (['conversations', 'sales', 'team', 'ai_usage', 'providers', 'orders_by_status'] as $report) {
        $this->get("/analytics/export?report={$report}&preset=30d")->assertOk();
    }

    $this->get('/analytics/export?report=nope')->assertSessionHasErrors('report');
});

it('exports over the API', function (): void {
    [, $ws] = $this->apiAsMember(MemberRole::Owner, Workspace::factory()->create(['timezone' => 'Asia/Dhaka']));
    analytics_fixture($ws);

    $res = $this->get('/api/v1/analytics/export?report=conversations&from=2026-12-09&to=2026-12-09')->assertOk();
    $lines = array_filter(explode("\n", substr($res->streamedContent(), 3)));

    expect(count($lines))->toBe(3); // header + A + B
});

it('respects billing plan gates for export and team analytics', function (): void {
    Gate::define('billing.feature', fn (?User $user, string $feature) => false);
    [, $ws] = $this->apiAsMember(MemberRole::Owner, Workspace::factory()->create());

    $this->getJson('/api/v1/analytics/export?report=daily')->assertForbidden()->assertJsonPath('code', 'PLAN_FEATURE_LOCKED');
    $this->getJson('/api/v1/analytics/team')->assertOk()->assertJsonPath('locked', true)->assertJsonPath('data', null);
    $this->getJson('/api/v1/analytics/overview')->assertOk()->assertJsonPath('locked', false);

    Gate::define('billing.feature', fn (?User $user, string $feature) => in_array($feature, ['csv_export', 'analytics_team'], true));
    $this->get('/api/v1/analytics/export?report=daily')->assertOk();
    $this->getJson('/api/v1/analytics/team')->assertJsonPath('locked', false);
});
