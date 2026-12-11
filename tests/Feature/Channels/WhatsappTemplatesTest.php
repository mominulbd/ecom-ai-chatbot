<?php

declare(strict_types=1);

use App\Enums\ChannelType;
use App\Enums\MemberRole;
use App\Enums\WaTemplateStatus;
use App\Jobs\Channels\SendOutboundMessage;
use App\Models\Channel;
use App\Models\Conversation;
use App\Models\WhatsappTemplate;
use App\Models\Workspace;
use App\Services\Meta\Data\ChannelCredentials;
use App\Services\Meta\MetaChannels;
use App\Services\Meta\WhatsappTemplates;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Support\Facades\Bus;
use Illuminate\Support\Facades\Http;

beforeEach(function (): void {
    Http::preventStrayRequests();
    Http::allowStrayRequests(['http://[::1]:5173/*', 'http://127.0.0.1:5173/*', 'http://localhost:5173/*']);
    config(['services.meta.graph_version' => 'v23.0', 'services.meta.app_id' => '111', 'services.meta.app_secret' => 's']);
});

function waChannel(Workspace $ws): Channel
{
    return CurrentWorkspace::runAs($ws, fn () => Channel::factory()->whatsapp()->create(['external_id' => 'PHONE1', 'external_parent_id' => 'WABA1']));
}

function waTemplate(Channel $channel, array $attrs = []): WhatsappTemplate
{
    return CurrentWorkspace::runAs((string) $channel->workspace_id, fn () => WhatsappTemplate::query()->create($attrs + [
        'channel_id' => $channel->id, 'waba_id' => 'WABA1', 'meta_template_id' => 'T1', 'name' => 'order_update', 'language' => 'bn',
        'category' => 'UTILITY', 'status' => WaTemplateStatus::Approved, 'quality_rating' => 'GREEN',
        'components' => WhatsappTemplates::normalize(['body' => ['text' => 'হ্যালো {{1}}, অর্ডার {{2}} রেডি।', 'examples' => ['রাফি', '#1042']]]),
    ]));
}

it('creates a template on Meta and stores it pending', function (): void {
    Http::fake(['graph.facebook.com/v23.0/WABA1/message_templates*' => Http::response(['id' => '777', 'status' => 'PENDING', 'category' => 'UTILITY'])]);
    [, $ws] = $this->apiAsMember();
    $channel = waChannel($ws);

    $this->postJson('/api/v1/channels/whatsapp/templates', [
        'channel_id' => $channel->id, 'name' => 'delivery_update', 'language' => 'bn', 'category' => 'UTILITY',
        'components' => ['body' => ['text' => 'প্রিয় {{1}}, পার্সেল রওনা দিয়েছে।', 'examples' => ['নুসরাত']], 'buttons' => [['type' => 'QUICK_REPLY', 'text' => 'ধন্যবাদ']]],
    ])->assertCreated()->assertJsonPath('data.status', 'PENDING')->assertJsonPath('data.name', 'delivery_update');

    Http::assertSent(function ($r) {
        $body = collect($r['components'])->firstWhere('type', 'BODY');

        return $r['name'] === 'delivery_update' && $body['example']['body_text'] === [['নুসরাত']];
    });
});

it('rejects templates that break Meta review rules before calling Meta', function (): void {
    Http::fake();
    [, $ws] = $this->apiAsMember();
    $channel = waChannel($ws);

    $this->postJson('/api/v1/channels/whatsapp/templates', [
        'channel_id' => $channel->id, 'name' => 'bad_one', 'language' => 'bn', 'category' => 'UTILITY',
        'components' => ['body' => ['text' => '{{1}} starts with a variable {{3}}', 'examples' => ['a', 'b']]],
    ])->assertStatus(422)->assertJsonPath('code', 'VALIDATION_FAILED');
    $this->postJson('/api/v1/channels/whatsapp/templates', ['channel_id' => $channel->id, 'name' => 'Bad Name', 'language' => 'xx', 'category' => 'AUTH', 'components' => []])
        ->assertStatus(422);
    Http::assertNothingSent();
});

it('syncs templates and removes ones deleted on Meta', function (): void {
    [, $ws] = $this->apiAsMember();
    $channel = waChannel($ws);
    waTemplate($channel, ['name' => 'gone', 'meta_template_id' => 'OLD']);
    Http::fake(['graph.facebook.com/*' => Http::response(['data' => [[
        'id' => '900', 'name' => 'eid_offer', 'language' => 'bn', 'status' => 'REJECTED', 'category' => 'MARKETING', 'rejected_reason' => 'PROMOTIONAL',
        'quality_score' => ['score' => 'UNKNOWN'], 'components' => [['type' => 'BODY', 'text' => 'ঈদ অফার {{1}}', 'example' => ['body_text' => [['২০%']]]]],
    ]], 'paging' => []])]);

    $this->postJson('/api/v1/channels/whatsapp/templates/sync')->assertOk();

    CurrentWorkspace::runAs($ws, function (): void {
        expect(WhatsappTemplate::query()->pluck('name')->all())->toBe(['eid_offer']);
        expect(WhatsappTemplate::query()->first()->status)->toBe(WaTemplateStatus::Rejected);
    });
    $this->getJson('/api/v1/channels/whatsapp/templates?status=REJECTED')->assertOk()->assertJsonCount(1, 'data');
});

it('deletes a template on Meta, agents cannot', function (): void {
    Http::fake(['*' => Http::response(['success' => true])]);
    [, $ws] = $this->apiAsMember();
    $t = waTemplate(waChannel($ws));

    $this->apiAsMember(MemberRole::Agent, $ws);
    $this->deleteJson("/api/v1/channels/whatsapp/templates/{$t->id}")->assertForbidden();

    $this->apiAsMember(MemberRole::Admin, $ws);
    $this->deleteJson("/api/v1/channels/whatsapp/templates/{$t->id}")->assertNoContent();
    Http::assertSent(fn ($r) => $r->method() === 'DELETE' && str_contains($r->url(), 'WABA1/message_templates') && str_contains($r->url(), 'name=order_update'));
});

it('sends an approved template outside the window and validates parameters', function (): void {
    Bus::fake([SendOutboundMessage::class]);
    [, $ws] = $this->apiAsMember(MemberRole::Agent);
    $channel = waChannel($ws);
    $t = waTemplate($channel);
    $conv = CurrentWorkspace::runAs($ws, fn () => Conversation::factory()->create(['channel_id' => $channel->id, 'channel_type' => ChannelType::Whatsapp, 'last_customer_message_at' => now()->subDays(5)]));

    $this->postJson("/api/v1/conversations/{$conv->id}/whatsapp-template", ['template_id' => $t->id, 'parameters' => ['body' => ['রাফি']]])
        ->assertStatus(422)->assertJsonPath('code', 'VALIDATION_FAILED');
    $this->postJson("/api/v1/conversations/{$conv->id}/whatsapp-template", ['template_id' => $t->id, 'parameters' => ['body' => ['রাফি', '#1042']]])
        ->assertCreated()->assertJsonPath('data.content.type', 'template');
    Bus::assertDispatched(SendOutboundMessage::class);
});

it('builds the Meta send payload for a template', function (): void {
    Http::fake(['*' => Http::response(['messages' => [['id' => 'wamid.T']]])]);
    $c = WhatsappTemplates::normalize(['body' => ['text' => 'হ্যালো {{1}}', 'examples' => ['x']], 'buttons' => [['type' => 'URL', 'text' => 'Track', 'url' => 'https://x.test/t/{{1}}', 'example' => 'https://x.test/t/1']]]);
    $adapter = app(MetaChannels::class)->adapter(ChannelType::Whatsapp);
    $res = $adapter->sendTemplate(new ChannelCredentials('TOKEN', 'PHONE1', 'WABA1'), '8801711000001', [
        'type' => 'template', 'name' => 'order_update', 'language' => 'bn', 'components' => $c, 'parameters' => ['body' => ['রাফি'], 'buttons' => [['index' => 0, 'value' => 'ABC']]],
    ]);

    expect($res->firstId())->toBe('wamid.T');
    Http::assertSent(fn ($r) => $r['type'] === 'template' && $r['template']['language']['code'] === 'bn'
        && $r['template']['components'][0]['parameters'][0]['text'] === 'রাফি'
        && $r['template']['components'][1]['sub_type'] === 'url' && str_contains($r->url(), '/PHONE1/messages') && str_contains($r->url(), 'appsecret_proof='));
});
