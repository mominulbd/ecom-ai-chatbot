<?php

declare(strict_types=1);

use App\Enums\ChannelType;
use App\Models\Channel;
use App\Models\Comment;
use App\Models\Workspace;
use App\Support\Tenancy\CurrentWorkspace;

const TT_API = 'business-api.tiktok.com/open_api/v1.3';

function ttConfigure(array $overrides = []): void
{
    config([
        'services.tiktok.app_id' => 'test-app',
        'services.tiktok.app_secret' => 'test-secret',
        'services.tiktok.redirect_uri' => 'https://app.test/tiktok/callback/',
        'services.tiktok.accounts_api_status' => 'approved',
        'services.tiktok.business_messaging_status' => 'pending',
        ...$overrides,
    ]);
}

/** TikTok API envelope. */
function ttOk(array $data = []): array
{
    return ['code' => 0, 'message' => 'OK', 'request_id' => 'req-1', 'data' => $data];
}

function ttChannel(Workspace $ws, array $attrs = []): Channel
{
    return CurrentWorkspace::runAs($ws, fn () => Channel::factory()->type(ChannelType::Tiktok)->create([
        'name' => 'Dhaka Fashion',
        'username' => 'dhakafashion',
        'external_id' => 'open-'.fake()->unique()->numerify('######'),
        'access_token' => 'act-1',
        'token_expires_at' => now()->addHours(20),
        'refresh_token' => 'rft-1',
        'refresh_token_expires_at' => now()->addYear(),
        'scopes' => ['comment.list', 'comment.list.manage', 'video.list'],
        'settings' => ['comment_reply_mode' => 'draft', 'notify_dm_available' => true],
        ...$attrs,
    ]));
}

function ttComment(Channel $channel, array $attrs = []): Comment
{
    return CurrentWorkspace::runAs($channel->workspace_id, fn () => Comment::query()->create([
        'channel_id' => $channel->id,
        'channel_type' => ChannelType::Tiktok,
        'post_external_id' => '7447001234567890001',
        'post_preview' => 'ঈদ কালেকশন',
        'external_id' => fake()->unique()->numerify('74470099900#####'),
        'author_external_id' => 'uid-1',
        'author_name' => 'নুসরাত জাহান',
        'text' => 'আপু দাম কত?',
        'commented_at' => now()->subMinutes(5),
        ...$attrs,
    ]));
}
