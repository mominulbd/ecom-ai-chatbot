<?php

declare(strict_types=1);

use App\Enums\MemberRole;
use App\Enums\MessageDirection;
use App\Enums\SenderType;
use App\Models\Conversation;
use App\Models\Message;
use App\Models\Order;
use App\Models\User;
use App\Models\Workspace;
use App\Support\Tenancy\CurrentWorkspace;
use Inertia\Testing\AssertableInertia as Assert;
use Laravel\Sanctum\Sanctum;

function dashboardActivity(Workspace $ws): void
{
    CurrentWorkspace::runAs($ws, function (): void {
        $at = now()->subHour();
        foreach (Conversation::factory()->count(3)->create(['created_at' => $at]) as $conversation) {
            Message::factory()->create(['conversation_id' => $conversation->id, 'created_at' => $at, 'sent_at' => $at]);
            Message::factory()->outbound()->create(['conversation_id' => $conversation->id, 'created_at' => $at->copy()->addSeconds(30), 'sent_at' => $at->copy()->addSeconds(30)]);
        }
        $human = Conversation::factory()->human()->create([
            'created_at' => $at,
            'handoff_reason' => 'delivery_charge',
            'handoff_at' => now()->subMinutes(30),
            'last_message_direction' => MessageDirection::Inbound,
        ]);
        Message::factory()->create(['conversation_id' => $human->id, 'created_at' => $at, 'sent_at' => $at]);
        $agent = Conversation::factory()->human()->closed()->create(['created_at' => $at]);
        Message::factory()->create(['conversation_id' => $agent->id, 'created_at' => $at, 'sent_at' => $at]);
        Message::factory()->outbound(SenderType::Agent)->create(['conversation_id' => $agent->id, 'created_at' => $at->copy()->addMinute(), 'sent_at' => $at->copy()->addMinute()]);
        Order::factory()->create(['total_minor' => 150000, 'created_at' => now()->subHour()]);
    });
}

it('redirects guests to login', function (): void {
    $this->get(route('dashboard'))->assertRedirect(route('login'));
});

it('sends users without a workspace to onboarding', function (): void {
    $this->actingAs(User::factory()->create());

    $this->get(route('dashboard'))->assertRedirect(route('onboarding'));
});

it('renders the setup layout for a new workspace with a deferred stats prop', function (): void {
    $this->actingAsMember();

    $this->get(route('dashboard'))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->component('workspace/dashboard')
            ->where('range', '7d')
            ->where('has_activity', false)
            ->where('setup.total', 10)
            ->has('setup.steps', 10)
            ->has('setup.ai_replies.limit')
            ->missing('stats')
            ->loadDeferredProps(fn (Assert $reload) => $reload
                ->where('stats.has_activity', false)
                ->where('stats.kpis.conversations.value', 0)));
});

it('renders stats for an active workspace and honours the range', function (): void {
    [, $ws] = $this->actingAsMember(MemberRole::Agent);
    dashboardActivity($ws);

    $this->get(route('dashboard', ['range' => '30d']))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->component('workspace/dashboard')
            ->where('range', '30d')
            ->where('has_activity', true)
            ->loadDeferredProps(fn (Assert $reload) => $reload
                ->where('stats.period.days', 30)
                ->where('stats.kpis.conversations.value', 5)
                ->where('stats.kpis.human_handled.value', 1)
                ->where('stats.kpis.orders.value', 1)
                ->where('stats.kpis.revenue_minor.value', 150000)
                ->where('stats.handoff_reasons.total', 1)
                ->has('stats.waiting.items', 1)
                ->has('stats.recent_orders', 1)));
});

it('rejects an unknown range', function (): void {
    $this->actingAsMember();

    $this->get(route('dashboard', ['range' => 'forever']))->assertSessionHasErrors('range');
});

it('serves the dashboard over the API', function (): void {
    [, $ws] = $this->apiAsMember(MemberRole::Agent);
    dashboardActivity($ws);

    $this->getJson('/api/v1/dashboard?range=today')
        ->assertOk()
        ->assertJsonPath('data.range', 'today')
        ->assertJsonPath('data.kpis.conversations.value', 5)
        ->assertJsonStructure(['data' => [
            'period' => ['from', 'to', 'days'],
            'kpis' => ['conversations', 'ai_handled_pct', 'human_handled', 'first_response_sec', 'orders', 'revenue_minor', 'lead_conversion_pct'],
            'trend', 'trend_summary', 'usage' => ['plan', 'limit', 'used'], 'channels' => ['rows', 'total'],
            'channel_health', 'automations', 'handoff_reasons', 'waiting', 'recent_orders', 'insights',
        ]]);

    $this->getJson('/api/v1/dashboard/setup')
        ->assertOk()
        ->assertJsonPath('data.total', 10)
        ->assertJsonStructure(['data' => ['steps' => [['key', 'done', 'optional', 'minutes', 'href']], 'completed', 'ai_replies']]);
});

it('validates the API range', function (): void {
    $this->apiAsMember();

    $this->getJson('/api/v1/dashboard?range=year')->assertStatus(422)->assertJsonPath('code', 'VALIDATION_FAILED');
});

it('never leaks another workspace into the dashboard', function (): void {
    $this->apiAsMember();
    dashboardActivity(Workspace::factory()->create());

    $this->getJson('/api/v1/dashboard')
        ->assertOk()
        ->assertJsonPath('data.kpis.conversations.value', 0)
        ->assertJsonPath('data.has_activity', false);
});

it('returns 409 on the API without a workspace', function (): void {
    Sanctum::actingAs(User::factory()->create());

    $this->getJson('/api/v1/dashboard')->assertStatus(409)->assertJsonPath('code', 'NO_WORKSPACE');
});
