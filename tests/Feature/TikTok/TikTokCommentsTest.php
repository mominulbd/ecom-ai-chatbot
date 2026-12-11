<?php

declare(strict_types=1);

use App\Enums\MemberRole;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Support\Facades\Http;

require_once __DIR__.'/helpers.php';

beforeEach(function (): void {
    ttConfigure();
});

it('lists TikTok comments with cursor pagination and filters', function (): void {
    [, $ws] = $this->apiAsMember(MemberRole::Agent);
    $channel = ttChannel($ws);
    ttComment($channel);
    ttComment($channel, ['public_reply_text' => 'ইনবক্স করুন', 'public_reply_by' => 'ai', 'public_reply_external_id' => 'r1', 'public_replied_at' => now()]);
    ttComment($channel, ['is_own' => true]);

    $this->getJson('/api/v1/tiktok/comments')->assertOk()->assertJsonCount(2, 'data')
        ->assertJsonStructure(['data' => [['id', 'video' => ['id'], 'author' => ['name'], 'text', 'state', 'private_reply_allowed']], 'meta' => ['next_cursor']])
        ->assertJsonPath('data.0.private_reply_allowed', false);
    $this->getJson('/api/v1/tiktok/comments?status=unreplied')->assertJsonCount(1, 'data')->assertJsonPath('data.0.state', 'unreplied');
    $this->getJson('/api/v1/tiktok/comments?status=replied')->assertJsonCount(1, 'data')->assertJsonPath('data.0.public_reply.by', 'ai');
    $this->getJson('/api/v1/tiktok/comments?status=bogus')->assertUnprocessable();
    $this->getJson('/api/v1/tiktok/comments?per_page=1')->assertJsonCount(1, 'data')->assertJson(fn ($j) => $j->whereType('meta.next_cursor', 'string')->etc());
});

it('posts a public reply through the TikTok API', function (): void {
    [, $ws] = $this->apiAsMember(MemberRole::Agent);
    $channel = ttChannel($ws);
    $comment = ttComment($channel);
    Http::fake([TT_API.'/business/comment/reply/create/' => Http::response(ttOk(['comment_id' => '7447009990000000999']))]);

    $this->postJson("/api/v1/tiktok/comments/{$comment->id}/reply", ['text' => ''])->assertUnprocessable();
    $this->postJson("/api/v1/tiktok/comments/{$comment->id}/reply", ['text' => str_repeat('a', 1201)])->assertUnprocessable();
    $this->postJson("/api/v1/tiktok/comments/{$comment->id}/reply", ['text' => 'দাম ৳১,৪৫০, ইনবক্স করুন'])->assertSuccessful();

    $comment = CurrentWorkspace::runAs($ws, fn () => $comment->fresh());
    expect($comment->public_reply_text)->toBe('দাম ৳১,৪৫০, ইনবক্স করুন')
        ->and($comment->public_reply_external_id)->toBe('7447009990000000999')
        ->and($comment->public_reply_by->value)->toBe('agent');
    Http::assertSent(fn ($r) => str_contains($r->url(), '/business/comment/reply/create/')
        && $r->header('Access-Token')[0] === 'act-1'
        && $r['business_id'] === $channel->external_id
        && $r['video_id'] === '7447001234567890001'
        && $r['comment_id'] === $comment->external_id);

    $this->postJson("/api/v1/tiktok/comments/{$comment->id}/reply", ['text' => 'again'])->assertStatus(409);
});

it('records a failed reply and lets the agent retry', function (): void {
    [, $ws] = $this->apiAsMember(MemberRole::Agent);
    $comment = ttComment(ttChannel($ws));
    Http::fake([TT_API.'/business/comment/reply/create/' => Http::response(['code' => 40002, 'message' => 'invalid comment', 'data' => []])]);

    $this->postJson("/api/v1/tiktok/comments/{$comment->id}/reply", ['text' => 'hello'])->assertSuccessful();

    $comment = CurrentWorkspace::runAs($ws, fn () => $comment->fresh());
    expect($comment->error)->not->toBeNull()->and($comment->public_reply_external_id)->toBeNull();
    $this->getJson('/api/v1/tiktok/comments?status=failed')->assertJsonCount(1, 'data')->assertJsonPath('data.0.state', 'failed');
});

it('hides and unhides a comment on TikTok', function (): void {
    [, $ws] = $this->apiAsMember(MemberRole::Agent);
    $channel = ttChannel($ws);
    $comment = ttComment($channel);
    Http::fake([TT_API.'/business/comment/hide/' => Http::response(ttOk())]);

    $this->postJson("/api/v1/tiktok/comments/{$comment->id}/hide", [])->assertUnprocessable();
    $this->postJson("/api/v1/tiktok/comments/{$comment->id}/hide", ['hidden' => true])->assertSuccessful();
    expect(CurrentWorkspace::runAs($ws, fn () => $comment->fresh())->is_hidden)->toBeTrue();
    Http::assertSent(fn ($r) => str_contains($r->url(), '/business/comment/hide/') && $r['action'] === 'HIDE' && $r['comment_id'] === $comment->external_id);

    $this->postJson("/api/v1/tiktok/comments/{$comment->id}/hide", ['hidden' => false])->assertSuccessful();
    expect(CurrentWorkspace::runAs($ws, fn () => $comment->fresh())->is_hidden)->toBeFalse();
    Http::assertSent(fn ($r) => str_contains($r->url(), '/business/comment/hide/') && $r['action'] === 'UNHIDE');
});

it('reverts the hidden flag when TikTok refuses', function (): void {
    [, $ws] = $this->apiAsMember(MemberRole::Agent);
    $comment = ttComment(ttChannel($ws));
    Http::fake([TT_API.'/business/comment/hide/' => Http::response(['code' => 40001, 'message' => 'no permission', 'data' => []])]);

    $this->postJson("/api/v1/tiktok/comments/{$comment->id}/hide", ['hidden' => true])->assertSuccessful();

    expect(CurrentWorkspace::runAs($ws, fn () => $comment->fresh())->is_hidden)->toBeFalse();
});

it('returns 404 for another workspace\'s comment', function (): void {
    [, $other] = $this->member();
    $foreign = ttComment(ttChannel($other));
    $this->apiAsMember(MemberRole::Owner);
    Http::fake();

    $this->postJson("/api/v1/tiktok/comments/{$foreign->id}/reply", ['text' => 'hi'])->assertNotFound();
    $this->postJson("/api/v1/tiktok/comments/{$foreign->id}/hide", ['hidden' => true])->assertNotFound();
    $this->postJson("/api/v1/tiktok/comments/{$foreign->id}/suggest")->assertNotFound();
    Http::assertNothingSent();
});

it('lists videos from the TikTok API', function (): void {
    [, $ws] = $this->apiAsMember(MemberRole::Agent);
    ttChannel($ws);
    Http::fake([TT_API.'/business/video/list/*' => Http::response(ttOk(['videos' => [[
        'item_id' => '7447001234567890001', 'caption' => 'ঈদ কালেকশন', 'share_url' => 'https://www.tiktok.com/@d/video/1',
        'thumbnail_url' => 'https://p.test/t.jpg', 'create_time' => 1765400000, 'comments' => 12, 'likes' => 40, 'video_views' => 900,
    ]], 'has_more' => true, 'cursor' => 1765400000]))]);

    $this->getJson('/api/v1/tiktok/videos')->assertOk()
        ->assertJsonPath('data.0.id', '7447001234567890001')
        ->assertJsonPath('data.0.caption', 'ঈদ কালেকশন')
        ->assertJsonPath('meta.has_more', true);
});

it('returns 404 for TikTok endpoints when no account is connected', function (): void {
    $this->apiAsMember(MemberRole::Owner);

    $this->getJson('/api/v1/tiktok/videos')->assertNotFound();
    $this->getJson('/api/v1/tiktok')->assertOk()->assertJsonPath('data.channel', null);
});
