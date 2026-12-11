<?php

declare(strict_types=1);

namespace Database\Seeders\Domain\Workspace;

use App\Enums\ActorType;
use App\Enums\ChannelStatus;
use App\Enums\ChannelType;
use App\Enums\ImpersonationMode;
use App\Enums\MemberRole;
use App\Enums\WebhookProvider;
use App\Enums\WebhookStatus;
use App\Enums\WorkspaceStatus;
use App\Models\AuditLog;
use App\Models\Channel;
use App\Models\Conversation;
use App\Models\FeatureFlag;
use App\Models\FeatureFlagOverride;
use App\Models\ImpersonationSession;
use App\Models\User;
use App\Models\WebhookEvent;
use App\Models\Workspace;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Database\Seeder;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * Admin console demo data (Figma 19): extra tenants (one active pilot, one with a broken channel, one
 * suspended), 30 days of messages + AI usage per tenant, webhook dead letters, failed sends with Meta
 * error codes, feature flags (incl. kill switches) with an override, an ended impersonation session and
 * platform audit entries. Idempotent.
 *
 *     php artisan db:seed --class='Database\Seeders\Domain\Workspace\AdminConsoleSeeder'
 */
class AdminConsoleSeeder extends Seeder
{
    /** @var list<array{slug: string, name: string, owner: string, email: string, phone: string, plan: string, status: WorkspaceStatus, business: string, channels: list<array{0: ChannelType, 1: string, 2: ChannelStatus, 3?: bool}>, volume: int}> */
    private const array TENANTS = [
        [
            'slug' => 'dhaka-jamdani-house', 'name' => 'Dhaka Jamdani House', 'owner' => 'Nusrat Jahan', 'email' => 'nusrat@jamdani.test',
            'phone' => '+8801711482910', 'plan' => 'growth', 'status' => WorkspaceStatus::Active, 'business' => 'fashion', 'volume' => 70,
            'channels' => [
                [ChannelType::Messenger, 'Dhaka Jamdani House', ChannelStatus::Active],
                [ChannelType::Instagram, '@dhakajamdanihouse', ChannelStatus::Active],
                [ChannelType::Whatsapp, '+880 1711-482910', ChannelStatus::Active, false],
            ],
        ],
        [
            'slug' => 'glow-skincare-bd', 'name' => 'Glow Skincare BD', 'owner' => 'Sharmin Sultana', 'email' => 'sharmin@glow.test',
            'phone' => '+8801306552187', 'plan' => 'growth', 'status' => WorkspaceStatus::Active, 'business' => 'beauty', 'volume' => 110,
            'channels' => [
                [ChannelType::Messenger, 'Glow Skincare BD', ChannelStatus::Active],
                [ChannelType::Whatsapp, '+880 1306-552187', ChannelStatus::Error],
            ],
        ],
        [
            'slug' => 'gadget-bari-bd', 'name' => 'Gadget Bari BD', 'owner' => 'Mahmudul Karim', 'email' => 'mahmud@gadgetbari.test',
            'phone' => '+8801715660192', 'plan' => 'starter', 'status' => WorkspaceStatus::Suspended, 'business' => 'electronics', 'volume' => 15,
            'channels' => [
                [ChannelType::Messenger, 'Gadget Bari BD', ChannelStatus::NeedsReauth],
            ],
        ],
    ];

    public function run(): void
    {
        CurrentWorkspace::bypass(function (): void {
            $admin = WorkspaceSeedContext::admin();

            foreach (self::TENANTS as $i => $spec) {
                $workspace = $this->tenant($spec, $i);
                $this->activity($workspace, $spec['volume'], $spec['plan'] === 'starter' ? 'gpt-4.1-mini' : null);
            }

            $demo = WorkspaceSeedContext::demo();
            $this->aiUsage($demo, 60);

            $this->webhookDeadLetters();
            $this->flags($admin);
            $this->impersonation($admin, $demo);
        });
    }

    /**
     * @param  array{slug: string, name: string, owner: string, email: string, phone: string, plan: string, status: WorkspaceStatus, business: string, channels: list<array<int, mixed>>, volume: int}  $spec
     */
    private function tenant(array $spec, int $index): Workspace
    {
        $owner = User::query()->firstOrNew(['email' => $spec['email']]);
        $owner->fill(['name' => $spec['owner'], 'password' => 'password', 'locale' => 'bn']);
        $owner->forceFill(['email_verified_at' => $owner->email_verified_at ?? now()])->save();

        $workspace = Workspace::query()->updateOrCreate(['slug' => $spec['slug']], [
            'name' => $spec['name'],
            'business_type' => $spec['business'],
            'phone' => $spec['phone'],
            'timezone' => 'Asia/Dhaka',
            'default_locale' => 'bn',
            'plan' => $spec['plan'],
            'status' => $spec['status'],
            'suspended_reason' => $spec['status'] === WorkspaceStatus::Suspended ? 'Chargeback dispute — paused pending review' : null,
            'owner_id' => $owner->id,
            'onboarded_at' => now()->subDays(40 + $index * 10),
            'last_active_at' => now()->subMinutes([2, 5, 60 * 24 * 9][$index] ?? 30),
        ]);
        if ($workspace->wasRecentlyCreated) {
            $workspace->forceFill(['created_at' => now()->subDays(55 - $index * 12)])->save();
        }

        $workspace->addMember($owner, MemberRole::Owner);
        $owner->forceFill(['current_workspace_id' => $owner->current_workspace_id ?? $workspace->id])->save();

        foreach (['Farhana Akter', 'Arif Hossain'] as $n => $name) {
            if ($index === 2 && $n > 0) {
                break;
            }
            $member = User::query()->firstOrNew(['email' => Str::slug($name).'.'.$spec['slug'].'@example.test']);
            $member->fill(['name' => $name, 'password' => 'password', 'locale' => 'bn']);
            $member->forceFill(['email_verified_at' => $member->email_verified_at ?? now()])->save();
            $workspace->addMember($member, $n === 0 ? MemberRole::Admin : MemberRole::Agent);
        }

        CurrentWorkspace::runAs($workspace, function (Workspace $ws) use ($spec, $owner): void {
            foreach ($spec['channels'] as $c => [$type, $name, $status]) {
                $subscribed = $spec['channels'][$c][3] ?? true;
                Channel::query()->updateOrCreate(
                    ['workspace_id' => $ws->id, 'type' => $type, 'name' => $name],
                    [
                        'status' => $status,
                        'external_id' => $this->externalId($type, $spec['slug'].$c),
                        'external_parent_id' => $type === ChannelType::Whatsapp ? '2289015533'.substr(md5($spec['slug']), 0, 5) : null,
                        'username' => $type === ChannelType::Instagram ? ltrim($name, '@') : null,
                        'access_token' => 'seed-token-'.Str::random(12),
                        'scopes' => ['pages_messaging'],
                        'webhook_subscribed' => $subscribed,
                        'last_event_at' => $status === ChannelStatus::Active ? now()->subSeconds(40 + $c * 30) : now()->subHours(3),
                        'last_error' => match ($status) {
                            ChannelStatus::NeedsReauth => 'OAuthException 190: Error validating access token (password changed)',
                            ChannelStatus::Error => 'Quality rating LOW · messaging tier 1K',
                            default => null,
                        },
                        'last_error_at' => $status === ChannelStatus::Active ? null : now()->subHours(3),
                        'token_expires_at' => $status === ChannelStatus::NeedsReauth ? now()->subHours(3) : now()->addDays(50),
                        'connected_by' => $owner->id,
                        'connected_at' => now()->subDays(30),
                    ],
                );
            }
        });

        return $workspace;
    }

    private function externalId(ChannelType $type, string $seed): string
    {
        $digits = substr(preg_replace('/\D/', '', (string) crc32($seed).crc32(strrev($seed))) ?? '', 0, 12);

        return match ($type) {
            ChannelType::Instagram => '1784'.str_pad($digits, 11, '7'),
            ChannelType::Whatsapp => '3019'.str_pad($digits, 11, '5'),
            default => '1045'.str_pad($digits, 11, '2'),
        };
    }

    /**
     * 30 days of messages (incl. some failed sends with Meta error codes) + AI usage for a seeded tenant.
     */
    private function activity(Workspace $workspace, int $perDay, ?string $model): void
    {
        $seeded = DB::table('messages')->where('workspace_id', $workspace->id)->where('idempotency_key', 'like', 'seed-admin-%')->exists();

        if (! $seeded) {
            CurrentWorkspace::runAs($workspace, function (Workspace $ws) use ($perDay): void {
                $channels = Channel::query()->get();
                $conversations = $channels->map(fn (Channel $channel) => Conversation::factory()->create([
                    'channel_id' => $channel->id,
                    'last_message_preview' => 'শাড়িটা কি স্টকে আছে?',
                ]));

                $rows = [];
                $errors = ['whatsapp' => ['131049', '131047', '130429'], 'messenger' => ['10/2018278', null], 'instagram' => ['200/2534041']];
                for ($d = 29; $d >= 0; $d--) {
                    $count = (int) round($perDay * (0.75 + 0.5 * ((29 - $d) / 29)) * (0.9 + mt_rand(0, 20) / 100));
                    for ($n = 0; $n < $count; $n++) {
                        $conversation = $conversations[$n % $conversations->count()];
                        $channel = $channels->firstWhere('id', $conversation->channel_id);
                        $at = Carbon::now()->subDays($d)->setTime(mt_rand(9, 22), mt_rand(0, 59), mt_rand(0, 59));
                        if ($at->isFuture()) {
                            $at = Carbon::now()->subMinutes(mt_rand(1, 300));
                        }
                        $inbound = $n % 2 === 0;
                        $failed = ! $inbound && $d === 0 && $n % 9 === 1;
                        $codes = $errors[$channel->type->value] ?? [null];
                        $rows[] = [
                            'id' => (string) Str::uuid7(),
                            'workspace_id' => $ws->id,
                            'conversation_id' => $conversation->id,
                            'channel_id' => $channel->id,
                            'direction' => $inbound ? 'inbound' : 'outbound',
                            'sender_type' => $inbound ? 'customer' : ($n % 6 === 1 ? 'agent' : 'ai'),
                            'content' => json_encode(['type' => 'text', 'text' => $inbound ? 'দাম কত?' : 'জি আপু, স্টকে আছে।']),
                            'text' => $inbound ? 'দাম কত?' : 'জি আপু, স্টকে আছে।',
                            'delivery_status' => $failed ? 'failed' : ($inbound ? 'delivered' : 'read'),
                            'error_code' => $failed ? $codes[$n % count($codes)] : null,
                            'error_message' => $failed ? 'Seeded delivery failure' : null,
                            'idempotency_key' => 'seed-admin-'.Str::random(16),
                            'sent_at' => $at,
                            'created_at' => $at,
                            'updated_at' => $at,
                        ];
                    }
                }

                foreach (array_chunk($rows, 500) as $chunk) {
                    DB::table('messages')->insert($chunk);
                }
            });
        }

        $this->aiUsage($workspace, (int) round($perDay * 0.8), $model);
    }

    private function aiUsage(Workspace $workspace, int $perDay, ?string $onlyModel = null): void
    {
        if (DB::table('ai_usage_events')->where('workspace_id', $workspace->id)->where('purpose', 'reply')->where('error', 'seed')->exists()) {
            return;
        }

        $models = $onlyModel !== null
            ? [['openai', $onlyModel, 1.0, 400, 1600]]
            : [['openai', 'gpt-4.1-mini', 0.68, 400, 1600], ['anthropic', 'claude-haiku-4-5', 0.24, 1000, 5000], ['gemini', 'gemini-2.5-flash', 0.08, 300, 2500]];
        $spike = $workspace->slug === 'glow-skincare-bd';

        $events = [];
        $counters = [];
        for ($d = 29; $d >= 0; $d--) {
            $day = Carbon::now('Asia/Dhaka')->subDays($d);
            $replies = (int) round($perDay * (0.8 + 0.4 * ((29 - $d) / 29)));
            $counters[$day->toDateString()] = $replies;
            // Aggregate events: one row per model per hour block keeps the table small but realistic.
            foreach ($models as [$provider, $model, $share, $inPrice, $outPrice]) {
                $calls = max(1, (int) round($replies * $share));
                $blocks = min($calls, 6);
                for ($b = 0; $b < $blocks; $b++) {
                    $n = intdiv($calls, $blocks) + ($b < $calls % $blocks ? 1 : 0);
                    $input = $n * mt_rand(900, 1400);
                    $output = $n * mt_rand(90, 160);
                    $cost = (int) round(($input * $inPrice + $output * $outPrice) / 1000);
                    if ($spike && $d === 0) {
                        $cost *= 6;
                    }
                    $at = $day->copy()->setTime(9 + $b * 2, mt_rand(0, 59))->utc();
                    if ($at->isFuture()) {
                        $at = Carbon::now()->subMinutes(mt_rand(1, 120));
                    }
                    $events[] = [
                        'id' => (string) Str::uuid7(),
                        'workspace_id' => $workspace->id,
                        'purpose' => 'reply',
                        'operation' => 'text',
                        'provider' => $provider,
                        'model' => $model,
                        'input_tokens' => $input,
                        'output_tokens' => $output,
                        'cost_usd_micros' => $cost,
                        'latency_ms' => mt_rand(700, 2400),
                        'success' => true,
                        'error' => 'seed',
                        'is_reply' => true,
                        'created_at' => $at,
                    ];
                }
            }
        }

        foreach (array_chunk($events, 500) as $chunk) {
            DB::table('ai_usage_events')->insert($chunk);
        }

        DB::table('usage_counters')->insertOrIgnore(array_map(fn (string $day, int $value): array => [
            'id' => (string) Str::uuid7(),
            'workspace_id' => $workspace->id,
            'day' => $day,
            'metric' => 'ai_replies',
            'value' => $value,
            'updated_at' => now(),
        ], array_keys($counters), array_values($counters)));
    }

    private function webhookDeadLetters(): void
    {
        $byName = Workspace::query()->whereIn('slug', array_column(self::TENANTS, 'slug'))->pluck('id', 'slug');
        $rows = [
            ['dlq_91822', WebhookProvider::MetaInstagram, 'instagram', 'messages', 'Graph 4 · rate limit (app)', 'dhaka-jamdani-house', 2],
            ['dlq_91821', WebhookProvider::MetaInstagram, 'instagram', 'comments', 'Timeout fetching media', 'glow-skincare-bd', 3],
            ['dlq_91818', WebhookProvider::MetaPage, 'page', 'messaging_postbacks', 'Tenant not found (stale Page map)', null, 9],
            ['dlq_91790', WebhookProvider::MetaWhatsapp, 'whatsapp_business_account', 'statuses', 'Schema: unknown field "pricing.type"', 'glow-skincare-bd', 25],
        ];

        foreach ($rows as [$key, $provider, $object, $field, $error, $slug, $minutes]) {
            WebhookEvent::query()->updateOrCreate(['dedupe_key' => 'seed:'.$key], [
                'provider' => $provider,
                'object' => $object,
                'signature_ok' => true,
                'body' => ['object' => $object, 'entry' => [['id' => $key, 'changes' => [['field' => $field, 'value' => ['redacted' => true]]]]]],
                'status' => WebhookStatus::Failed,
                'attempts' => 5,
                'error' => $error,
                'workspace_id' => $slug ? ($byName[$slug] ?? null) : null,
                'received_at' => now()->subMinutes($minutes),
                'last_attempt_at' => now()->subMinutes(max(1, $minutes - 1)),
            ]);
        }

        if (! WebhookEvent::query()->where('dedupe_key', 'like', 'seed:ok-%')->exists()) {
            for ($i = 0; $i < 60; $i++) {
                $at = now()->subMinutes($i * 20 + mt_rand(0, 15));
                WebhookEvent::query()->create([
                    'provider' => [WebhookProvider::MetaPage, WebhookProvider::MetaInstagram, WebhookProvider::MetaWhatsapp][$i % 3],
                    'object' => ['page', 'instagram', 'whatsapp_business_account'][$i % 3],
                    'dedupe_key' => 'seed:ok-'.$i,
                    'signature_ok' => $i !== 17,
                    'body' => ['object' => 'page', 'entry' => [['messaging' => [['redacted' => true]]]]],
                    'status' => $i === 17 ? WebhookStatus::Ignored : WebhookStatus::Processed,
                    'attempts' => 1,
                    'workspace_id' => $byName->values()[$i % max(1, $byName->count())] ?? null,
                    'received_at' => $at,
                    'last_attempt_at' => $at,
                    'processed_at' => $at->addMilliseconds(mt_rand(400, 4000)),
                ]);
            }
        }
    }

    private function flags(?User $admin): void
    {
        $flags = [
            ['ai.auto_reply', 'AI auto-reply (all tenants)', true, 100, true],
            ['ai.voice_notes', 'Voice note STT', true, 100, true],
            ['wa.marketing_sends', 'WhatsApp marketing sends', true, 100, true],
            ['tiktok.dm_beta', 'TikTok DMs (beta)', false, 100, true],
            ['ai.order_draft_v2', 'Order draft card with COD/advance', true, 50, false],
            ['inbox.bulk_reply', 'Bulk reply to comments', true, 100, false],
            ['wa.coexistence', 'WhatsApp Business app Coexistence', false, 0, false],
        ];

        foreach ($flags as [$key, $description, $enabled, $rollout, $kill]) {
            FeatureFlag::query()->firstOrCreate(['key' => $key], [
                'description' => $description,
                'enabled' => $enabled,
                'rollout_percent' => $rollout,
                'is_kill_switch' => $kill,
                'updated_by' => $admin?->id,
            ]);
        }

        $jamdani = Workspace::query()->where('slug', 'dhaka-jamdani-house')->first();
        $flag = FeatureFlag::query()->where('key', 'wa.coexistence')->first();
        if ($jamdani !== null && $flag !== null) {
            FeatureFlagOverride::query()->updateOrCreate(
                ['feature_flag_id' => $flag->id, 'workspace_id' => $jamdani->id],
                ['enabled' => true, 'reason' => 'Pilot: Coexistence number', 'updated_by' => $admin?->id],
            );
        }
    }

    private function impersonation(?User $admin, Workspace $demo): void
    {
        if ($admin === null) {
            return;
        }

        $jamdani = Workspace::query()->where('slug', 'dhaka-jamdani-house')->first() ?? $demo;
        $suspended = Workspace::query()->where('slug', 'gadget-bari-bd')->first();

        if (! ImpersonationSession::query()->where('ticket_ref', '#4907')->exists()) {
            $started = now()->subDays(1)->setTime(14, 2);
            $session = ImpersonationSession::query()->create([
                'admin_user_id' => $admin->id,
                'workspace_id' => $jamdani->id,
                'mode' => ImpersonationMode::ReadOnly,
                'reason' => 'Merchant reports WhatsApp template rejected; need to check template settings and error.',
                'ticket_ref' => '#4907',
                'started_at' => $started,
                'expires_at' => $started->addMinutes(30),
                'ended_at' => $started->addMinutes(18),
            ]);

            $this->audit('admin.impersonation_started', $jamdani->id, $admin, $started, ['mode' => 'read_only', 'duration_min' => 30, 'ticket_ref' => '#4907'],
                $session->reason, 'impersonation_session', $session->id, $session->id);
            foreach (['/inbox', '/channels', '/channels/whatsapp/templates', '/team'] as $i => $path) {
                $this->audit('impersonation.page_view', $jamdani->id, $admin, $started->addMinutes(1 + $i * 3), ['path' => $path], null, 'impersonation_session', $session->id, $session->id);
            }
            $this->audit('admin.impersonation_ended', $jamdani->id, $admin, $started->addMinutes(18), ['ended_by' => 'admin', 'duration_sec' => 1080],
                null, 'impersonation_session', $session->id, $session->id);

            if ($suspended !== null) {
                $this->audit('admin.workspace_suspended', $suspended->id, $admin, now()->subDays(9), ['from' => 'active', 'to' => 'suspended'],
                    'Chargeback dispute — paused pending review', 'workspace', $suspended->id);
            }
            $this->audit('flag.kill_switch.off', null, $admin, now()->subDays(2)->setTime(22, 10), ['key' => 'tiktok.dm_beta', 'before' => ['enabled' => true], 'after' => ['enabled' => false]],
                'TikTok DM review pending', 'feature_flag', null);
            $this->audit('flag.override_set', $jamdani->id, $admin, now()->subDays(3), ['key' => 'wa.coexistence', 'before' => null, 'after' => true],
                'Pilot: Coexistence number', 'feature_flag', null);
        }
    }

    /**
     * @param  array<string, mixed>  $diff
     */
    private function audit(string $action, ?string $workspaceId, User $admin, \DateTimeInterface $at, array $diff, ?string $reason, ?string $targetType, ?string $targetId, ?string $impersonationId = null): void
    {
        AuditLog::query()->create([
            'workspace_id' => $workspaceId,
            'actor_type' => ActorType::PlatformAdmin,
            'actor_user_id' => $admin->id,
            'impersonation_id' => $impersonationId,
            'action' => $action,
            'target_type' => $targetType,
            'target_id' => $targetId,
            'reason' => $reason,
            'diff' => $diff,
            'ip' => '103.112.54.18',
            'user_agent' => 'Mozilla/5.0 (Macintosh) Chrome/131',
            'created_at' => $at,
        ]);
    }
}
