<?php

declare(strict_types=1);

use App\Enums\AiMode;
use App\Enums\ChannelType;
use App\Enums\ConversationStatus;
use App\Enums\DeliveryStatus;
use App\Enums\MemberRole;
use App\Enums\MessageDirection;
use App\Enums\SenderType;
use App\Events\Inbox\ConversationUpdated;
use App\Events\Inbox\MessageCreated;
use App\Jobs\Ai\GenerateAiReply;
use App\Jobs\Channels\HideComment;
use App\Jobs\Channels\ReplyToComment;
use App\Jobs\Channels\SendOutboundMessage;
use App\Models\Channel;
use App\Models\Conversation;
use App\Models\Message;
use App\Models\Note;
use App\Models\Tag;
use App\Models\User;
use App\Models\Workspace;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Support\Facades\Bus;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Str;

beforeEach(function (): void {
    // Never hit Meta / the AI from feature tests: the CHANNELS and AI jobs are asserted, not run.
    Bus::fake([
        SendOutboundMessage::class,
        ReplyToComment::class,
        HideComment::class,
        GenerateAiReply::class,
    ]);
});

function inboxConversation(Workspace $ws, array $attrs = []): Conversation
{
    return CurrentWorkspace::runAs($ws, fn () => Conversation::factory()->create($attrs));
}

it('lists conversations with filters and counts', function (): void {
    [$user, $ws] = $this->apiAsMember(MemberRole::Agent);
    $mine = inboxConversation($ws, ['assignee_user_id' => $user->id, 'unread_count' => 2]);
    inboxConversation($ws, ['ai_mode' => AiMode::Human, 'last_message_direction' => MessageDirection::Inbound]);
    inboxConversation($ws, ['status' => ConversationStatus::Closed]);

    $this->getJson('/api/v1/conversations')->assertOk()->assertJsonCount(2, 'data')
        ->assertJsonStructure(['data' => [['id', 'channel_type', 'contact' => ['id', 'name'], 'status', 'ai_mode', 'window' => ['is_open', 'expires_at'], 'tags']], 'meta' => ['next_cursor', 'per_page']]);
    $this->getJson('/api/v1/conversations?view=mine')->assertJsonCount(1, 'data')->assertJsonPath('data.0.id', $mine->id);
    $this->getJson('/api/v1/conversations?view=needs_human')->assertJsonCount(1, 'data');
    $this->getJson('/api/v1/conversations?view=resolved')->assertJsonCount(1, 'data');
    $this->getJson('/api/v1/conversations/counts')->assertOk()
        ->assertJsonPath('data.all', 2)->assertJsonPath('data.mine', 1)->assertJsonPath('data.unread', 1)->assertJsonPath('data.resolved', 1);
});

it('validates list filters', function (): void {
    $this->apiAsMember();
    $this->getJson('/api/v1/conversations?view=bogus&per_page=500')->assertStatus(422)->assertJsonPath('code', 'VALIDATION_FAILED');
});

it('hides other workspaces conversations', function (): void {
    $this->apiAsMember();
    $foreign = inboxConversation(Workspace::factory()->create());

    $this->getJson("/api/v1/conversations/{$foreign->id}")->assertNotFound();
    $this->getJson("/api/v1/conversations/{$foreign->id}/messages")->assertNotFound();
    $this->postJson("/api/v1/conversations/{$foreign->id}/messages", ['text' => 'hi'])->assertNotFound();
});

it('pages message history backwards', function (): void {
    [, $ws] = $this->apiAsMember();
    $c = inboxConversation($ws);
    CurrentWorkspace::runAs($ws, function () use ($c): void {
        foreach (range(1, 5) as $i) {
            Message::factory()->create(['conversation_id' => $c->id, 'sent_at' => now()->subMinutes(10 - $i), 'text' => "m{$i}"]);
        }
    });

    $first = $this->getJson("/api/v1/conversations/{$c->id}/messages?per_page=3")->assertOk()->assertJsonCount(3, 'data');
    expect($first->json('data.0.text'))->toBe('m5');
    $cursor = $first->json('meta.next_cursor');
    $this->getJson("/api/v1/conversations/{$c->id}/messages?per_page=3&cursor={$cursor}")->assertJsonCount(2, 'data')->assertJsonPath('data.1.text', 'm1');
});

it('sends an agent reply, pauses the AI and is idempotent', function (): void {
    Event::fake([MessageCreated::class, ConversationUpdated::class]);
    [$user, $ws] = $this->apiAsMember(MemberRole::Agent);
    $c = inboxConversation($ws);
    $id = (string) Str::uuid();

    $this->postJson("/api/v1/conversations/{$c->id}/messages", ['text' => 'জি আপু, স্টকে আছে', 'client_message_id' => $id])
        ->assertCreated()->assertJsonPath('data.delivery_status', 'queued')->assertJsonPath('data.sender_type', 'agent');
    $this->postJson("/api/v1/conversations/{$c->id}/messages", ['text' => 'জি আপু, স্টকে আছে', 'client_message_id' => $id])->assertCreated();

    $c->refresh();
    expect($c->ai_mode)->toBe(AiMode::Human)->and($c->ai_paused_reason)->toBe('takeover')->and($c->assignee_user_id)->toBe($user->id);
    CurrentWorkspace::runAs($ws, fn () => expect(Message::query()->where('sender_type', 'agent')->count())->toBe(1)
        ->and(Message::query()->where('sender_type', 'system')->count())->toBe(1));
    Event::assertDispatched(MessageCreated::class);
    Bus::assertDispatchedTimes(SendOutboundMessage::class, 1);
});

it('blocks free-form sends outside the 24h window', function (): void {
    [, $ws] = $this->apiAsMember();
    $c = inboxConversation($ws, ['last_customer_message_at' => now()->subHours(30)]);

    $this->postJson("/api/v1/conversations/{$c->id}/messages", ['text' => 'hello'])->assertStatus(409)->assertJsonPath('code', 'CHANNEL_WINDOW_CLOSED');
    $this->postJson("/api/v1/conversations/{$c->id}/messages", [])->assertStatus(422);
});

it('takes over and gives back to the AI', function (): void {
    [$user, $ws] = $this->apiAsMember(MemberRole::Agent);
    $c = inboxConversation($ws);

    $this->postJson("/api/v1/conversations/{$c->id}/takeover")->assertOk()->assertJsonPath('data.ai_mode', 'human')->assertJsonPath('data.assignee.id', $user->id);
    $this->postJson("/api/v1/conversations/{$c->id}/give-back")->assertOk()->assertJsonPath('data.ai_mode', 'ai')->assertJsonPath('data.ai_paused_reason', null);
});

it('lets agents assign only themselves', function (): void {
    [$agent, $ws] = $this->apiAsMember(MemberRole::Agent);
    $other = User::factory()->withWorkspace($ws, MemberRole::Agent)->create();
    $c = inboxConversation($ws);

    $this->postJson("/api/v1/conversations/{$c->id}/assign", ['assignee_id' => $other->id])->assertForbidden();
    $this->postJson("/api/v1/conversations/{$c->id}/assign", ['assignee_id' => $agent->id])->assertOk()->assertJsonPath('data.assignee.id', $agent->id);
    $this->postJson("/api/v1/conversations/{$c->id}/assign", ['assignee_id' => null])->assertOk()->assertJsonPath('data.assignee', null);
});

it('lets owners assign members but not outsiders', function (): void {
    [, $ws] = $this->apiAsMember(MemberRole::Owner);
    $agent = User::factory()->withWorkspace($ws, MemberRole::Agent)->create();
    $stranger = User::factory()->create();
    $c = inboxConversation($ws);

    $this->postJson("/api/v1/conversations/{$c->id}/assign", ['assignee_id' => $agent->id])->assertOk();
    $this->postJson("/api/v1/conversations/{$c->id}/assign", ['assignee_id' => $stranger->id])->assertStatus(422);
});

it('resolves and reopens a conversation', function (): void {
    [, $ws] = $this->apiAsMember();
    $c = inboxConversation($ws, ['unread_count' => 3]);

    $this->patchJson("/api/v1/conversations/{$c->id}/status", ['status' => 'closed'])->assertOk()->assertJsonPath('data.status', 'closed')->assertJsonPath('data.unread_count', 0);
    $this->patchJson("/api/v1/conversations/{$c->id}/status", ['status' => 'open'])->assertOk()->assertJsonPath('data.status', 'open');
    $this->patchJson("/api/v1/conversations/{$c->id}/status", ['status' => 'nope'])->assertStatus(422);
});

it('syncs tags and rejects foreign tags', function (): void {
    [, $ws] = $this->apiAsMember(MemberRole::Agent);
    $c = inboxConversation($ws);
    $tag = CurrentWorkspace::runAs($ws, fn () => Tag::query()->create(['name' => 'ভিআইপি']));
    $foreign = CurrentWorkspace::runAs(Workspace::factory()->create(), fn () => Tag::query()->create(['name' => 'x']));

    $this->putJson("/api/v1/conversations/{$c->id}/tags", ['tag_ids' => [$tag->id]])->assertOk()->assertJsonPath('data.tags.0.name', 'ভিআইপি');
    $this->putJson("/api/v1/conversations/{$c->id}/tags", ['tag_ids' => [$foreign->id]])->assertStatus(422);
});

it('marks a conversation read', function (): void {
    [, $ws] = $this->apiAsMember();
    $c = inboxConversation($ws, ['unread_count' => 4]);

    $this->postJson("/api/v1/conversations/{$c->id}/read")->assertOk()->assertJsonPath('data.unread_count', 0);
});

it('manages notes with author rules', function (): void {
    [$agent, $ws] = $this->apiAsMember(MemberRole::Agent);
    $c = inboxConversation($ws);
    $owner = User::factory()->withWorkspace($ws, MemberRole::Owner)->create();
    $foreignNote = CurrentWorkspace::runAs($ws, fn () => Note::query()->create(['conversation_id' => $c->id, 'author_user_id' => $owner->id, 'body' => 'owner note']));

    $id = $this->postJson("/api/v1/conversations/{$c->id}/notes", ['body' => '@নুসরাত রিফিউজ হিস্টোরি দেখো'])->assertCreated()->json('data.id');
    $this->postJson("/api/v1/conversations/{$c->id}/notes", ['body' => ''])->assertStatus(422);
    $this->getJson("/api/v1/conversations/{$c->id}/notes")->assertOk()->assertJsonCount(2, 'data');
    $this->patchJson("/api/v1/conversations/{$c->id}/notes/{$id}", ['body' => 'edited'])->assertOk()->assertJsonPath('data.body', 'edited');
    $this->patchJson("/api/v1/conversations/{$c->id}/notes/{$foreignNote->id}", ['body' => 'hack'])->assertForbidden();
    $this->deleteJson("/api/v1/conversations/{$c->id}/notes/{$foreignNote->id}")->assertForbidden();
    $this->deleteJson("/api/v1/conversations/{$c->id}/notes/{$id}")->assertNoContent();
});

it('manages tags with role rules', function (): void {
    [, $ws] = $this->apiAsMember(MemberRole::Agent);
    $id = $this->postJson('/api/v1/tags', ['name' => 'রিপিট', 'color' => '#16A34A'])->assertCreated()->json('data.id');
    $this->postJson('/api/v1/tags', ['name' => 'রিপিট'])->assertStatus(422);
    $this->getJson('/api/v1/tags')->assertOk()->assertJsonCount(1, 'data');
    $this->patchJson("/api/v1/tags/{$id}", ['name' => 'x'])->assertForbidden();
    $this->deleteJson("/api/v1/tags/{$id}")->assertForbidden();
});

it('retries only failed outbound messages', function (): void {
    [, $ws] = $this->apiAsMember();
    $c = inboxConversation($ws);
    [$failed, $ok] = CurrentWorkspace::runAs($ws, fn () => [
        Message::factory()->outbound(SenderType::Agent)->create(['conversation_id' => $c->id, 'delivery_status' => DeliveryStatus::Failed, 'error_code' => 'X', 'error_message' => 'boom']),
        Message::factory()->outbound(SenderType::Agent)->create(['conversation_id' => $c->id]),
    ]);

    $this->postJson("/api/v1/conversations/{$c->id}/messages/{$failed->id}/retry")->assertOk()->assertJsonPath('data.delivery_status', 'queued')->assertJsonPath('data.error', null);
    $this->postJson("/api/v1/conversations/{$c->id}/messages/{$ok->id}/retry")->assertStatus(409);
});

it('lists assignees and returns AI_UNAVAILABLE for suggestions without the AI domain', function (): void {
    [, $ws] = $this->apiAsMember();
    $c = inboxConversation($ws);

    $this->getJson('/api/v1/inbox/assignees')->assertOk()->assertJsonStructure(['data' => [['user_id', 'name', 'role', 'open_count']]]);
    if (! class_exists('App\\Actions\\Ai\\SuggestReply')) {
        $this->postJson("/api/v1/conversations/{$c->id}/suggest-reply")->assertStatus(503)->assertJsonPath('code', 'AI_UNAVAILABLE');
    }
});

it('refuses sends on a disconnected channel', function (): void {
    [, $ws] = $this->apiAsMember();
    $c = CurrentWorkspace::runAs($ws, function () {
        $ch = Channel::factory()->type(ChannelType::Messenger)->create(['status' => 'needs_reauth']);

        return Conversation::factory()->create(['channel_id' => $ch->id]);
    });

    $this->postJson("/api/v1/conversations/{$c->id}/messages", ['text' => 'hi'])->assertStatus(409)->assertJsonPath('code', 'CHANNEL_NEEDS_REAUTH');
});
