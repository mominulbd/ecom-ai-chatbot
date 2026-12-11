<?php

declare(strict_types=1);

use App\Enums\MemberRole;
use App\Enums\SenderType;
use App\Jobs\Channels\HideComment;
use App\Jobs\Channels\ReplyToComment;
use App\Jobs\Channels\SendOutboundMessage;
use App\Jobs\TikTok\HideTikTokComment;
use App\Jobs\TikTok\ReplyToTikTokComment;
use App\Models\Conversation;
use App\Models\Message;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Support\Facades\Bus;

require_once __DIR__.'/../TikTok/helpers.php';

/*
 * Shared-inbox integration with the TIKTOK domain: TikTok DM window rules for agent sends, no private replies on
 * TikTok comments, and comment reply / hide delegated to App\Actions\TikTok\TikTokCommentActions.
 */

beforeEach(function (): void {
    ttConfigure();
    Bus::fake([SendOutboundMessage::class, ReplyToComment::class, HideComment::class, ReplyToTikTokComment::class, HideTikTokComment::class]);
});

function inboxTikTokConversation($ws, bool $customerWrote): Conversation
{
    $channel = ttChannel($ws);

    return CurrentWorkspace::runAs($ws, function () use ($channel, $customerWrote) {
        $c = Conversation::factory()->create(['channel_id' => $channel->id, 'channel_type' => 'tiktok', 'last_customer_message_at' => $customerWrote ? now()->subHour() : null]);
        if ($customerWrote) {
            Message::factory()->state(['conversation_id' => $c->id, 'channel_id' => $c->channel_id, 'sent_at' => now()->subHour(), 'sender_type' => SenderType::Customer])->create();
        }

        return $c;
    });
}

it('applies the TikTok DM window to agent sends', function (): void {
    [, $ws] = $this->apiAsMember(MemberRole::Agent);
    $closed = inboxTikTokConversation($ws, false);
    $open = inboxTikTokConversation($ws, true);

    $this->getJson("/api/v1/conversations/{$closed->id}")->assertOk()->assertJsonPath('data.window.is_open', false);
    $this->postJson("/api/v1/conversations/{$closed->id}/messages", ['text' => 'আপু, দাম ৳১,২০০'])
        ->assertStatus(409)->assertJsonPath('code', 'WINDOW_CLOSED');

    $this->getJson("/api/v1/conversations/{$open->id}")->assertJsonPath('data.window.is_open', true);
    $this->postJson("/api/v1/conversations/{$open->id}/messages", ['text' => 'আপু, দাম ৳১,২০০'])->assertCreated();
    Bus::assertDispatched(SendOutboundMessage::class);
});

it('never offers or sends private replies on TikTok comments', function (): void {
    [, $ws] = $this->apiAsMember(MemberRole::Agent);
    $comment = ttComment(ttChannel($ws));

    $this->getJson("/api/v1/comments/{$comment->id}")->assertOk()->assertJsonPath('data.private_reply_allowed', false);
    $this->postJson("/api/v1/comments/{$comment->id}/reply", ['text' => 'ইনবক্সে দেখুন', 'private' => true])
        ->assertStatus(409)->assertJsonPath('code', 'CHANNEL_WINDOW_CLOSED');
    Bus::assertNotDispatched(ReplyToComment::class);
});

it('routes TikTok comment reply and hide through the TikTok actions', function (): void {
    [, $ws] = $this->apiAsMember(MemberRole::Agent);
    $comment = ttComment(ttChannel($ws));

    $this->postJson("/api/v1/comments/{$comment->id}/reply", ['text' => 'জি আপু, দাম ৳৯৫০'])->assertOk()
        ->assertJsonPath('data.public_reply.text', 'জি আপু, দাম ৳৯৫০');
    Bus::assertDispatched(ReplyToTikTokComment::class);
    Bus::assertNotDispatched(ReplyToComment::class);

    $this->postJson("/api/v1/comments/{$comment->id}/hide", ['hidden' => true])->assertOk()->assertJsonPath('data.is_hidden', true);
    Bus::assertDispatched(HideTikTokComment::class);
    Bus::assertNotDispatched(HideComment::class);
});
