<?php

declare(strict_types=1);

namespace Database\Seeders\Domain;

use App\Enums\ChannelStatus;
use App\Enums\ChannelType;
use App\Enums\ReplyActor;
use App\Models\Channel;
use App\Models\Comment;
use App\Models\FeatureFlag;
use App\Models\Workspace;
use App\Support\Features;
use App\Support\Tenancy\CurrentWorkspace;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Database\Seeder;

/**
 * TikTok demo data (Figma 11 Channels: "@dhakafashion · কমেন্ট চালু · DM রিভিউ চলছে"): the `tiktok_dm` flag (off),
 * a connected TikTok account with placeholder tokens (they will not work against TikTok) and Bangla comments.
 *
 *     php artisan db:seed --class='Database\Seeders\Domain\TikTokSeeder'
 */
class TikTokSeeder extends Seeder
{
    public function run(): void
    {
        FeatureFlag::query()->firstOrCreate(['key' => 'tiktok_dm'], [
            'description' => 'TikTok DMs (Business Messaging API). Keep off until TikTok approves the DSPR.',
            'enabled' => false,
            'rollout_percent' => 100,
            'is_kill_switch' => false,
        ]);
        Features::flush();

        $workspace = CurrentWorkspace::id() !== null
            ? CurrentWorkspace::get()
            : Workspace::query()->where('slug', DatabaseSeeder::DEMO_SLUG)->first();
        if ($workspace === null) {
            return;
        }

        CurrentWorkspace::runAs($workspace, function (): void {
            $channel = Channel::query()->where('type', ChannelType::Tiktok)->where('external_id', 'demo-tiktok-open-id')->first()
                ?? new Channel(['type' => ChannelType::Tiktok, 'external_id' => 'demo-tiktok-open-id']);
            $channel->fill([
                'name' => 'Dhaka Fashion',
                'username' => 'dhakafashion',
                'status' => ChannelStatus::Active,
                'access_token' => 'demo-not-a-real-token',
                'token_expires_at' => now()->addHours(20),
                'refresh_token' => 'demo-not-a-real-refresh-token',
                'refresh_token_expires_at' => now()->addYear(),
                'scopes' => ['user.info.basic', 'user.info.username', 'user.info.profile', 'video.list', 'comment.list', 'comment.list.manage'],
                'ai_enabled' => true,
                'webhook_subscribed' => true,
                'settings' => ['comment_reply_mode' => 'draft', 'notify_dm_available' => true],
                'connected_at' => $channel->connected_at ?? now()->subDays(12),
                'last_event_at' => now()->subMinutes(4),
                'disconnected_at' => null,
            ])->save();

            $video = ['id' => '7447001234567890001', 'caption' => 'নতুন ঈদ কালেকশন 🌙 জামদানি শাড়ি ও কুর্তি · অর্ডার করতে ইনবক্স করুন', 'url' => 'https://www.tiktok.com/@dhakafashion/video/7447001234567890001'];
            $rows = [
                ['7447009990000000001', 'নুসরাত জাহান', 'আপু এই শাড়িটার দাম কত? ঢাকার বাইরে ডেলিভারি হবে?', 4, null, false],
                ['7447009990000000002', 'Rafi Ahmed', 'Kurti ta L size e ache? price koto', 18, ['কুর্তিটি L সাইজে আছে, দাম ৳১,৪৫০। অর্ডার করতে আমাদের ইনবক্স করুন 😊', ReplyActor::Ai], false],
                ['7447009990000000003', 'Sadia Islam', 'কালার কি ছবির মতোই হবে?', 42, null, false],
                ['7447009990000000004', 'promo_bd_99', 'ফ্রি তে ফলোয়ার বাড়াতে এখানে ক্লিক করুন 👉 bit.ly/xxxx', 65, null, true],
                ['7447009990000000005', 'তানিয়া রহমান', 'গতবারের অর্ডার খুব ভালো ছিল ❤️', 130, ['ধন্যবাদ আপু! আবার আসবেন 🥰', ReplyActor::Agent], false],
            ];
            foreach ($rows as [$id, $name, $text, $minutesAgo, $reply, $hidden]) {
                Comment::query()->updateOrCreate(
                    ['channel_id' => $channel->id, 'external_id' => $id],
                    [
                        'channel_type' => ChannelType::Tiktok,
                        'post_external_id' => $video['id'],
                        'post_permalink' => $video['url'],
                        'post_preview' => $video['caption'],
                        'author_external_id' => 'demo-uid-'.substr($id, -3),
                        'author_name' => $name,
                        'text' => $text,
                        'is_hidden' => $hidden,
                        'is_own' => false,
                        'public_reply_text' => $reply[0] ?? null,
                        'public_reply_by' => $reply[1] ?? null,
                        'public_reply_external_id' => $reply !== null ? 'demo-reply-'.$id : null,
                        'public_replied_at' => $reply !== null ? now()->subMinutes($minutesAgo - 2) : null,
                        'commented_at' => now()->subMinutes($minutesAgo),
                    ],
                );
            }
        });
    }
}
