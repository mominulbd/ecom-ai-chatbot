<?php

declare(strict_types=1);

use App\Jobs\TikTok\AutoReplyTikTokComment;
use App\Jobs\TikTok\ProcessTikTokWebhook;
use App\Models\Comment;
use App\Models\WebhookEvent;
use App\Services\TikTok\WebhookSignature;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Support\Facades\Bus;
use Illuminate\Support\Facades\Http;

require_once __DIR__.'/helpers.php';

beforeEach(function (): void {
    ttConfigure();
});

function ttCommentEvent(string $openId, array $content = []): string
{
    return json_encode([
        'client_key' => 'test-app',
        'event' => 'comment.update',
        'create_time' => time(),
        'user_openid' => $openId,
        'content' => json_encode([
            'comment_id' => 7447009990000000111,
            'video_id' => 7447001234567890001,
            'parent_comment_id' => 7447001234567890001,
            'comment_type' => 'comment',
            'comment_action' => 'insert',
            'timestamp' => (int) (microtime(true) * 1000),
            'unique_identifier' => 'buyer_bd',
            'text' => 'আপু দাম কত?',
            ...$content,
        ]),
    ], JSON_UNESCAPED_UNICODE);
}

function ttPostWebhook($test, string $body, ?string $signature)
{
    return $test->call('POST', '/webhooks/tiktok', [], [], [], array_filter([
        'CONTENT_TYPE' => 'application/json',
        'HTTP_ACCEPT' => 'application/json',
        'HTTP_TIKTOK_SIGNATURE' => $signature,
    ]), $body);
}

it('verifies the TikTok-Signature header (t=…,s=HMAC-SHA256(t.body))', function (): void {
    $body = '{"a":1}';
    $t = 1_700_000_000;
    $header = WebhookSignature::header($body, 'test-secret', $t);

    expect($header)->toBe('t='.$t.',s='.hash_hmac('sha256', $t.'.'.$body, 'test-secret'))
        ->and(WebhookSignature::verify($header, $body, 'test-secret', 300, $t + 10))->toBeTrue()
        ->and(WebhookSignature::verify($header, $body.' ', 'test-secret', 300, $t + 10))->toBeFalse()
        ->and(WebhookSignature::verify($header, $body, 'other', 300, $t + 10))->toBeFalse()
        ->and(WebhookSignature::verify($header, $body, 'test-secret', 300, $t + 301))->toBeFalse()
        ->and(WebhookSignature::verify(null, $body, 'test-secret'))->toBeFalse()
        ->and(WebhookSignature::verify('garbage', $body, 'test-secret'))->toBeFalse();
});

it('rejects unsigned, forged and stale webhooks', function (): void {
    Bus::fake([ProcessTikTokWebhook::class]);
    $body = ttCommentEvent('open-1');

    ttPostWebhook($this, $body, null)->assertUnauthorized();
    ttPostWebhook($this, $body, WebhookSignature::header($body, 'wrong-secret'))->assertUnauthorized();
    ttPostWebhook($this, $body, WebhookSignature::header($body, 'test-secret', time() - 3600))->assertUnauthorized();

    Bus::assertNotDispatched(ProcessTikTokWebhook::class);
    expect(WebhookEvent::query()->count())->toBe(0);
});

it('stores a signed webhook once and queues processing', function (): void {
    Bus::fake([ProcessTikTokWebhook::class]);
    $body = ttCommentEvent('open-1');
    $sig = WebhookSignature::header($body, 'test-secret');

    ttPostWebhook($this, $body, $sig)->assertOk();
    ttPostWebhook($this, $body, $sig)->assertOk();

    expect(WebhookEvent::query()->count())->toBe(1);
    Bus::assertDispatchedTimes(ProcessTikTokWebhook::class, 1);
});

it('ingests a new comment from comment.update (end to end)', function (): void {
    Bus::fake([AutoReplyTikTokComment::class]);
    [, $ws] = $this->member();
    $channel = ttChannel($ws);
    Http::fake([
        TT_API.'/business/comment/list/*' => Http::response(ttOk(['comments' => [[
            'comment_id' => '7447009990000000111', 'video_id' => '7447001234567890001', 'user_id' => 'u-9',
            'unique_identifier' => 'buyer_bd', 'username' => 'buyer_bd', 'display_name' => 'Rafi Ahmed',
            'text' => 'আপু দাম কত?', 'status' => 'PUBLIC', 'create_time' => time(),
        ]], 'has_more' => false, 'cursor' => 0])),
        TT_API.'/business/video/list/*' => Http::response(ttOk(['videos' => [[
            'item_id' => '7447001234567890001', 'caption' => 'ঈদ কালেকশন', 'share_url' => 'https://www.tiktok.com/@dhakafashion/video/7447001234567890001',
            'thumbnail_url' => 'https://p.test/t.jpg', 'create_time' => time(),
        ]], 'has_more' => false, 'cursor' => 0])),
    ]);

    $body = ttCommentEvent($channel->external_id);
    ttPostWebhook($this, $body, WebhookSignature::header($body, 'test-secret'))->assertOk();

    $comment = CurrentWorkspace::runAs($ws, fn () => Comment::query()->sole());
    expect($comment->external_id)->toBe('7447009990000000111')
        ->and($comment->post_external_id)->toBe('7447001234567890001')
        ->and($comment->author_name)->toBe('Rafi Ahmed')
        ->and($comment->text)->toBe('আপু দাম কত?')
        ->and($comment->post_preview)->toBe('ঈদ কালেকশন')
        ->and($comment->is_hidden)->toBeFalse();
    expect(WebhookEvent::query()->sole()->status->value)->toBe('processed');
    Bus::assertNotDispatched(AutoReplyTikTokComment::class); // reply mode = draft
});

it('auto-replies when the account reply mode is auto', function (): void {
    Bus::fake([AutoReplyTikTokComment::class]);
    [, $ws] = $this->member();
    $channel = ttChannel($ws, ['settings' => ['comment_reply_mode' => 'auto']]);
    Http::fake([TT_API.'/*' => Http::response(ttOk(['comments' => [], 'videos' => [], 'has_more' => false]))]);

    $body = ttCommentEvent($channel->external_id, ['display_name' => 'Rafi']);
    ttPostWebhook($this, $body, WebhookSignature::header($body, 'test-secret'))->assertOk();

    Bus::assertDispatched(AutoReplyTikTokComment::class);
});

it('applies hide and delete actions to known comments', function (): void {
    [, $ws] = $this->member();
    $channel = ttChannel($ws);
    $comment = ttComment($channel, ['external_id' => '7447009990000000111']);

    foreach (['set_to_hidden' => true, 'set_to_public' => false] as $action => $hidden) {
        $body = ttCommentEvent($channel->external_id, ['comment_action' => $action]);
        ttPostWebhook($this, $body, WebhookSignature::header($body, 'test-secret'))->assertOk();
        expect(CurrentWorkspace::runAs($ws, fn () => $comment->fresh())->is_hidden)->toBe($hidden);
    }

    $body = ttCommentEvent($channel->external_id, ['comment_action' => 'delete']);
    ttPostWebhook($this, $body, WebhookSignature::header($body, 'test-secret'))->assertOk();
    expect(CurrentWorkspace::runAs($ws, fn () => $comment->fresh())->error)->toBe('deleted_on_tiktok');
    Http::assertNothingSent();
});

it('ignores events for unknown accounts', function (): void {
    $body = ttCommentEvent('open-unknown');
    ttPostWebhook($this, $body, WebhookSignature::header($body, 'test-secret'))->assertOk();

    expect(WebhookEvent::query()->sole())->status->value->toBe('ignored')->error->toBe('unknown_account');
});

it('does not ingest DMs while the tiktok_dm flag is off', function (): void {
    [, $ws] = $this->member();
    $channel = ttChannel($ws);
    $body = json_encode(['client_key' => 'test-app', 'event' => 'im_receive_msg', 'create_time' => time(), 'user_openid' => $channel->external_id,
        'content' => json_encode(['conversation_id' => 'conv-1', 'message_id' => 'm-1', 'timestamp' => time() * 1000, 'type' => 'text', 'text' => ['body' => 'hi'], 'from_user' => ['id' => 'cust-1', 'role' => 'personal_account']])]);

    ttPostWebhook($this, $body, WebhookSignature::header($body, 'test-secret'))->assertOk();

    expect(WebhookEvent::query()->sole()->status->value)->toBe('ignored');
});
