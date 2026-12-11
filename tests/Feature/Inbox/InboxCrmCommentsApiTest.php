<?php

declare(strict_types=1);

use App\Enums\ChannelType;
use App\Enums\MemberRole;
use App\Jobs\Ai\GenerateAiReply;
use App\Jobs\Channels\HideComment;
use App\Jobs\Channels\ReplyToComment;
use App\Jobs\Channels\SendOutboundMessage;
use App\Models\Channel;
use App\Models\Comment;
use App\Models\Contact;
use App\Models\Conversation;
use App\Models\Order;
use App\Models\Tag;
use App\Models\Workspace;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Support\Facades\Bus;

beforeEach(function (): void {
    // Never hit Meta / the AI from feature tests: the CHANNELS and AI jobs are asserted, not run.
    Bus::fake([
        SendOutboundMessage::class,
        ReplyToComment::class,
        HideComment::class,
        GenerateAiReply::class,
    ]);
});

function inboxComment(Workspace $ws, array $attrs = []): Comment
{
    return CurrentWorkspace::runAs($ws, function () use ($attrs) {
        $channel = Channel::query()->where('type', 'fb_comments')->first() ?? Channel::factory()->type(ChannelType::FbComments)->create();

        return Comment::query()->create([
            'channel_id' => $channel->id,
            'channel_type' => 'fb_comments',
            'post_external_id' => 'post_1',
            'post_preview' => 'ঈদ কালেকশন ২০২৭',
            'external_id' => 'c_'.fake()->unique()->numerify('########'),
            'author_external_id' => '123',
            'author_name' => 'রাকিব হাসান',
            'text' => 'আপু শাড়িটার দাম কত?',
            'intent' => 'price_query',
            'commented_at' => now()->subHour(),
            ...$attrs,
        ]);
    });
}

it('lists comments, posts and stats', function (): void {
    [, $ws] = $this->apiAsMember(MemberRole::Agent);
    inboxComment($ws);
    inboxComment($ws, ['public_reply_text' => 'ইনবক্সে দেখুন', 'public_reply_by' => 'ai']);

    $this->getJson('/api/v1/comments')->assertOk()->assertJsonCount(2, 'data')
        ->assertJsonStructure(['data' => [['id', 'post' => ['external_id', 'preview'], 'author' => ['name'], 'text', 'public_reply', 'private_reply_allowed']]]);
    $this->getJson('/api/v1/comments?status=unreplied')->assertJsonCount(1, 'data');
    $this->getJson('/api/v1/comments?status=ai_replied')->assertJsonCount(1, 'data');
    $this->getJson('/api/v1/comments/posts')->assertOk()->assertJsonPath('data.0.total_comments', 2)->assertJsonPath('data.0.unreplied_comments', 1);
    $this->getJson('/api/v1/comments/stats')->assertOk()->assertJsonPath('data.unreplied', 1);
    $this->getJson('/api/v1/comments?status=nope')->assertStatus(422);
});

it('replies publicly and privately once within 7 days', function (): void {
    [, $ws] = $this->apiAsMember(MemberRole::Agent);
    $c = inboxComment($ws);
    $old = inboxComment($ws, ['commented_at' => now()->subDays(8)]);

    $this->postJson("/api/v1/comments/{$c->id}/reply", ['text' => 'দাম ৳৩,৪৫০'])->assertOk()->assertJsonPath('data.public_reply.text', 'দাম ৳৩,৪৫০');
    $this->postJson("/api/v1/comments/{$c->id}/reply", ['text' => 'ইনবক্সে দেখুন', 'private' => true])->assertOk()->assertJsonPath('data.private_reply_allowed', false);
    $this->postJson("/api/v1/comments/{$c->id}/reply", ['text' => 'again', 'private' => true])->assertStatus(409);
    $this->postJson("/api/v1/comments/{$old->id}/reply", ['text' => 'late', 'private' => true])->assertStatus(409)->assertJsonPath('code', 'CHANNEL_WINDOW_CLOSED');
    $this->postJson("/api/v1/comments/{$c->id}/reply", ['text' => ''])->assertStatus(422);
    Bus::assertDispatched(ReplyToComment::class, fn ($job) => $job->private === true);
});

it('hides and unhides comments, isolated per workspace', function (): void {
    [, $ws] = $this->apiAsMember();
    $c = inboxComment($ws);
    $foreign = inboxComment(Workspace::factory()->create());

    $this->postJson("/api/v1/comments/{$c->id}/hide", ['hidden' => true])->assertOk()->assertJsonPath('data.is_hidden', true);
    $this->postJson("/api/v1/comments/{$c->id}/hide", ['hidden' => false])->assertOk()->assertJsonPath('data.is_hidden', false);
    $this->postJson("/api/v1/comments/{$foreign->id}/hide", ['hidden' => true])->assertNotFound();
    $this->getJson("/api/v1/comments/{$foreign->id}")->assertNotFound();
});

it('lists, shows and updates contacts with stats', function (): void {
    [, $ws] = $this->apiAsMember(MemberRole::Agent);
    [$contact, $tag] = CurrentWorkspace::runAs($ws, function () {
        $contact = Contact::factory()->create(['display_name' => 'মাহমুদুল হক', 'phone' => '+8801611903355']);
        Order::factory()->create(['contact_id' => $contact->id, 'status' => 'delivered', 'total_minor' => 250000]);
        Order::factory()->create(['contact_id' => $contact->id, 'status' => 'returned', 'total_minor' => 100000]);
        Conversation::factory()->create(['contact_id' => $contact->id]);
        Contact::factory()->create(['display_name' => 'অন্য কেউ']);

        return [$contact, Tag::query()->create(['name' => 'ঝুঁকি'])];
    });

    $this->getJson('/api/v1/contacts?q='.urlencode('মাহমুদুল'))->assertOk()->assertJsonCount(1, 'data')
        ->assertJsonPath('data.0.orders_count', 2)->assertJsonPath('data.0.total_spent_minor', 250000)->assertJsonPath('data.0.delivery_success_rate', 0.5);
    $this->getJson('/api/v1/contacts?q=01611')->assertJsonCount(1, 'data');
    $this->getJson("/api/v1/contacts/{$contact->id}")->assertOk()->assertJsonStructure(['data' => ['identities', 'tags', 'orders', 'conversations']]);
    $this->patchJson("/api/v1/contacts/{$contact->id}", ['phone' => '01712-345678', 'lead_stage' => 'negotiating', 'custom_fields' => ['সাইজ' => 'XL']])
        ->assertOk()->assertJsonPath('data.phone', '+8801712345678')->assertJsonPath('data.lead_stage', 'negotiating')->assertJsonPath('data.custom_fields.সাইজ', 'XL');
    $this->patchJson("/api/v1/contacts/{$contact->id}", ['phone' => '12345'])->assertStatus(422);
    $this->putJson("/api/v1/contacts/{$contact->id}/tags", ['tag_ids' => [$tag->id]])->assertOk()->assertJsonPath('data.tags.0.name', 'ঝুঁকি');
    $this->getJson("/api/v1/contacts?tag_id={$tag->id}")->assertJsonCount(1, 'data');
});

it('isolates contacts and restricts export to managers', function (): void {
    [, $ws] = $this->apiAsMember(MemberRole::Agent);
    $foreign = CurrentWorkspace::runAs(Workspace::factory()->create(), fn () => Contact::factory()->create());

    $this->getJson("/api/v1/contacts/{$foreign->id}")->assertNotFound();
    $this->patchJson("/api/v1/contacts/{$foreign->id}", ['name' => 'x'])->assertNotFound();
    $this->get('/api/v1/contacts/export')->assertForbidden();
});

it('exports contacts as CSV for owners', function (): void {
    [, $ws] = $this->apiAsMember(MemberRole::Owner);
    CurrentWorkspace::runAs($ws, fn () => Contact::factory()->create(['display_name' => 'নুসরাত জাহান']));

    $res = $this->get('/api/v1/contacts/export')->assertOk();
    expect($res->streamedContent())->toContain('নুসরাত জাহান');
});
