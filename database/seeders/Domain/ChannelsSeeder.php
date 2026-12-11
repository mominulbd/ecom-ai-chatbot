<?php

declare(strict_types=1);

namespace Database\Seeders\Domain;

use App\Enums\ChannelStatus;
use App\Enums\ChannelType;
use App\Enums\WaTemplateCategory;
use App\Enums\WaTemplateStatus;
use App\Models\Channel;
use App\Models\User;
use App\Models\WhatsappTemplate;
use App\Models\Workspace;
use App\Support\Tenancy\CurrentWorkspace;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Database\Seeder;

/**
 * Channels demo data (Figma 11 Channels / List 37:47850): FB Page "Demo Fashion BD" (Messenger + comments),
 * Instagram @demofashionbd, WhatsApp +8801XXXXXXXXX (Coexistence, payment-method warning), one disconnected Page
 * in needs_reauth, and 4 WhatsApp templates in different review states. Tokens are fake (encrypted cast).
 *
 * Idempotent: reuses the first channel of each type (the inbox seeder attaches its conversations to them).
 */
class ChannelsSeeder extends Seeder
{
    public const string PAGE_ID = '100200300400500';

    public const string OUTLET_PAGE_ID = '100200300400999';

    public const string IG_ID = '17841400000000001';

    public const string WA_PHONE_ID = '109876543210987';

    public const string WABA_ID = '203040506070809';

    public function run(): void
    {
        $ws = CurrentWorkspace::check() ? CurrentWorkspace::get() : Workspace::query()->where('slug', DatabaseSeeder::DEMO_SLUG)->first();
        if (! $ws) {
            $this->command?->warn('ChannelsSeeder: demo workspace not found, run the DatabaseSeeder first.');

            return;
        }

        CurrentWorkspace::runAs($ws, function () use ($ws): void {
            $owner = User::query()->find($ws->owner_id);
            $now = now();
            $ok = fn (array $extra = []) => ['checked_at' => $now->copy()->subMinutes(12)->toIso8601String(), 'issue' => null, 'missing_scopes' => [], 'checks' => [
                ['key' => 'token', 'status' => 'ok'], ['key' => 'webhook', 'status' => 'ok'], ...$extra,
            ]];

            $this->upsert(ChannelType::Messenger, self::PAGE_ID, [
                'name' => 'Demo Fashion BD',
                'settings' => ['page_category' => 'Clothing (Brand)', 'meta_user_id' => '10159000000000001'],
                'health' => $ok(),
                'last_event_at' => $now->copy()->subMinutes(2),
            ], $owner);
            $this->upsert(ChannelType::FbComments, self::PAGE_ID, [
                'name' => 'Demo Fashion BD',
                'settings' => ['page_category' => 'Clothing (Brand)', 'meta_user_id' => '10159000000000001'],
                'health' => $ok(),
                'last_event_at' => $now->copy()->subMinutes(3),
            ], $owner);
            $this->upsert(ChannelType::Instagram, self::IG_ID, [
                'name' => 'Demo Fashion BD',
                'username' => 'demofashionbd',
                'token_expires_at' => $now->copy()->addDays(52),
                'scopes' => ['instagram_business_basic', 'instagram_business_manage_messages', 'instagram_business_manage_comments'],
                'settings' => ['comments_enabled' => true, 'account_type' => 'BUSINESS'],
                'health' => $ok([['key' => 'message_access', 'status' => 'ok']]),
                'last_event_at' => $now->copy()->subMinutes(11),
            ], $owner);
            $wa = $this->upsert(ChannelType::Whatsapp, self::WA_PHONE_ID, [
                'name' => 'Demo Fashion BD',
                'username' => '+880 1711-845210',
                'external_parent_id' => self::WABA_ID,
                'settings' => [
                    'coexistence' => true, 'display_phone_number' => '+880 1711-845210', 'verified_name' => 'Demo Fashion BD',
                    'quality_rating' => 'GREEN', 'messaging_tier' => 'TIER_1K', 'registered' => true, 'payment_method' => false, 'history_sync' => 'requested',
                ],
                'health' => $ok([['key' => 'payment_method', 'status' => 'warn'], ['key' => 'quality', 'status' => 'ok', 'value' => 'GREEN']]),
                'last_event_at' => $now->copy()->subMinutes(5),
            ], $owner);
            $this->upsert(ChannelType::Messenger, self::OUTLET_PAGE_ID, [
                'name' => 'Demo Fashion Outlet',
                'status' => ChannelStatus::NeedsReauth,
                'settings' => ['page_category' => 'Shopping & retail', 'meta_user_id' => '10159000000000001'],
                'health' => ['checked_at' => $now->copy()->subMinutes(20)->toIso8601String(), 'issue' => 'token_invalid', 'missing_scopes' => [], 'checks' => [
                    ['key' => 'token', 'status' => 'fail'], ['key' => 'webhook', 'status' => 'ok'],
                ]],
                'last_event_at' => $now->copy()->subHours(2),
                'last_error' => 'meta:190/460 Error validating access token: The session has been invalidated because the user changed their password.',
                'last_error_at' => $now->copy()->subHours(2),
            ], $owner, primary: false);

            $templates = [
                ['order_confirmation', 'bn', WaTemplateCategory::Utility, WaTemplateStatus::Approved, null, 'GREEN',
                    'আসসালামু আলাইকুম {{1}}! আপনার অর্ডার {{2}} কনফার্ম হয়েছে। মোট {{3}} টাকা, ক্যাশ অন ডেলিভারি।', ['রাফি', '#DF-1042', '১,৮৫০']],
                ['delivery_update', 'bn', WaTemplateCategory::Utility, WaTemplateStatus::Pending, null, 'UNKNOWN',
                    'প্রিয় {{1}}, আপনার পার্সেল আজ ডেলিভারির জন্য রওনা দিয়েছে। ট্র্যাকিং নম্বর {{2}}।', ['নুসরাত', 'PTH-55821']],
                ['eid_offer', 'bn', WaTemplateCategory::Marketing, WaTemplateStatus::Rejected, 'PROMOTIONAL', 'UNKNOWN',
                    '{{1}} ঈদ অফার! সব শাড়িতে ২০% ছাড়, শুধু এই সপ্তাহে।', ['🎉']],
                ['cart_reminder', 'en', WaTemplateCategory::Marketing, WaTemplateStatus::Paused, 'Low quality: customers blocked this template', 'RED',
                    'Hi {{1}}, you left items in your cart. Reply YES and we will keep them for you today.', ['Farhan']],
            ];
            foreach ($templates as $i => [$name, $lang, $cat, $status, $reason, $quality, $body, $examples]) {
                WhatsappTemplate::query()->updateOrCreate(
                    ['channel_id' => $wa->id, 'name' => $name, 'language' => $lang],
                    [
                        'waba_id' => self::WABA_ID,
                        'meta_template_id' => (string) (900000000000100 + $i),
                        'category' => $cat,
                        'status' => $status,
                        'rejected_reason' => $reason,
                        'quality_rating' => $quality,
                        'components' => [
                            'header' => null,
                            'body' => ['text' => $body, 'examples' => $examples],
                            'footer' => ['text' => 'Demo Fashion BD'],
                            'buttons' => $name === 'order_confirmation' ? [['type' => 'QUICK_REPLY', 'text' => 'ধন্যবাদ']] : [],
                            'unsupported' => [],
                        ],
                        'created_by' => $owner?->id,
                        'status_updated_at' => $now->copy()->subDays(3 - min(3, $i)),
                        'last_synced_at' => $now->copy()->subHour(),
                    ],
                );
            }
        });
    }

    /**
     * @param  array<string, mixed>  $values
     */
    private function upsert(ChannelType $type, string $externalId, array $values, ?User $owner, bool $primary = true): Channel
    {
        $channel = Channel::query()->where('type', $type->value)->where('external_id', $externalId)->first();
        if ($channel === null && $primary) {
            // Reuse the first live channel of this type (other seeders attach data to it).
            $channel = Channel::query()->where('type', $type->value)->whereNull('disconnected_at')
                ->where('external_id', '!=', self::OUTLET_PAGE_ID)->orderBy('created_at')->first();
        }
        $channel ??= new Channel;
        $channel->forceFill([
            'type' => $type,
            'external_id' => $externalId,
            'status' => ChannelStatus::Active,
            'access_token' => 'demo-'.$type->value.'-token-'.substr(hash('sha256', $externalId), 0, 24),
            'scopes' => [],
            'ai_enabled' => true,
            'webhook_subscribed' => true,
            'connected_by' => $owner?->id,
            'connected_at' => $channel->connected_at ?? now()->subMonths(3),
            'disconnected_at' => null,
            ...$values,
        ])->save();

        return $channel;
    }
}
