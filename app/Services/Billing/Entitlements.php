<?php

declare(strict_types=1);

namespace App\Services\Billing;

use App\Actions\Billing\StartTrial;
use App\Enums\Billing\SubscriptionStatus;
use App\Enums\ChannelStatus;
use App\Exceptions\DomainException;
use App\Models\Invitation;
use App\Models\Membership;
use App\Models\Plan;
use App\Models\Subscription;
use App\Models\Workspace;
use App\Notifications\Billing\UsageAlert;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;
use Throwable;

/**
 * Plan limits and quotas for a workspace (the single source of truth other domains call).
 *
 *     $e = app(Entitlements::class);
 *     $e->can($ws, 'ai_reply');            // AI may write a reply now (quota left + pass not in grace)
 *     $e->can($ws, 'risk_score');          // plan feature flag
 *     $e->limit($ws, 'seats');             // int|null (null = unlimited), add-ons included
 *     $e->remaining($ws, 'ai_replies');    // plan replies left this cycle + top-up credits
 *     $e->consume($ws, 'ai_replies', 1);   // meter a non-gateway reply (e.g. voice note); gateway replies are metered already
 *
 * Gates for other domains: billing.add-seat, billing.connect-channel (type), billing.create-product,
 * billing.add-knowledge, billing.ai-reply, billing.feature (key).
 */
class Entitlements
{
    /** Limit keys and how usage is counted. */
    public const array LIMIT_KEYS = ['ai_replies', 'seats', 'fb_pages', 'ig_accounts', 'wa_numbers', 'products', 'knowledge_files', 'workspaces'];

    /** @var array<string, Subscription> */
    private array $subs = [];

    /** @var array<string, int> */
    private array $usedMemo = [];

    public function subscription(Workspace $workspace): Subscription
    {
        if (isset($this->subs[$workspace->id])) {
            return $this->subs[$workspace->id];
        }

        $sub = Subscription::query()->forWorkspace($workspace)->first()
            ?? app(StartTrial::class)->handle($workspace);

        return $this->subs[$workspace->id] = $sub;
    }

    /** The subscription's plan; an unlimited stand-in when plans are not seeded (fails open for non-billing tests). */
    public function plan(Workspace $workspace): Plan
    {
        $sub = $this->subscription($workspace);

        return $sub->plan ?? new Plan([
            'key' => $sub->plan_key,
            'name' => Str::headline($sub->plan_key),
            'price_minor' => 0,
            'ai_replies' => $sub->ai_replies_quota,
            'limits' => array_fill_keys(array_diff(self::LIMIT_KEYS, ['ai_replies']), null),
            'features' => [],
        ]);
    }

    /** Drop per-request caches (after a plan change or in tests). */
    public function flush(?Workspace $workspace = null): void
    {
        if ($workspace === null) {
            $this->subs = $this->usedMemo = [];

            return;
        }

        unset($this->subs[$workspace->id], $this->usedMemo[$workspace->id]);
    }

    /** Limit for a key, add-ons included. null = unlimited. */
    public function limit(Workspace $workspace, string $key): ?int
    {
        $sub = $this->subscription($workspace);

        if ($key === 'ai_replies') {
            return $sub->ai_replies_quota;
        }

        $base = $this->plan($workspace)->limit($key);
        if ($base === null) {
            return null;
        }

        return $base + match ($key) {
            'seats' => $sub->addon('seats'),
            'fb_pages', 'ig_accounts' => $sub->addon('fb_ig'),
            'wa_numbers' => $sub->addon('wa_numbers'),
            default => 0,
        };
    }

    /** Current usage of a limit key. */
    public function usage(Workspace $workspace, string $key): int
    {
        return match ($key) {
            'ai_replies' => $this->aiRepliesUsed($workspace),
            'seats' => Membership::query()->where('workspace_id', $workspace->id)->count()
                + Invitation::query()->forWorkspace($workspace)->where('status', 'pending')->count(),
            'fb_pages' => $this->channelCount($workspace, 'messenger'),
            'ig_accounts' => $this->channelCount($workspace, 'instagram'),
            'wa_numbers' => $this->channelCount($workspace, 'whatsapp'),
            'products' => (int) DB::table('products')->where('workspace_id', $workspace->id)->whereNull('deleted_at')->count(),
            'knowledge_files' => (int) DB::table('knowledge_documents')->where('workspace_id', $workspace->id)->count(),
            'workspaces' => 1,
            default => 0,
        };
    }

    /**
     * Remaining units. For ai_replies: plan replies left this cycle + usable top-up credits (0 while the AI is paused).
     * null = unlimited.
     */
    public function remaining(Workspace $workspace, string $key): ?int
    {
        if ($key === 'ai_replies') {
            $sub = $this->subscription($workspace);

            if (! $sub->aiActive()) {
                return 0;
            }

            return $this->planRepliesLeft($workspace) + $this->usableCredits($workspace);
        }

        $limit = $this->limit($workspace, $key);

        return $limit === null ? null : max(0, $limit - $this->usage($workspace, $key));
    }

    /**
     * Whether the workspace may do something now. Keys: ai_reply, add_seat, connect_channel:<type>,
     * create_product, add_knowledge, or any plan feature key (risk_score, pathao_redx, csv_export, ...).
     */
    public function can(Workspace $workspace, string $feature): bool
    {
        if (str_starts_with($feature, 'connect_channel:')) {
            $key = match (substr($feature, 16)) {
                'messenger', 'fb_comments' => 'fb_pages',
                'instagram' => 'ig_accounts',
                'whatsapp' => 'wa_numbers',
                default => null,
            };

            return $key === null || $this->hasRoom($workspace, $key);
        }

        return match ($feature) {
            'ai_reply', 'ai_replies' => ($this->remaining($workspace, 'ai_replies') ?? 1) > 0,
            'add_seat' => $this->hasRoom($workspace, 'seats'),
            'create_product' => $this->hasRoom($workspace, 'products'),
            'add_knowledge' => $this->hasRoom($workspace, 'knowledge_files'),
            default => $this->featureOn($workspace, $feature),
        };
    }

    /**
     * Throw PLAN_LIMIT_REACHED (403) unless `$count` more units fit. Limit keys: seats, fb_pages, ig_accounts,
     * wa_numbers, products, knowledge_files. Fails open when billing is not installed / plans are not seeded.
     *
     *     app(Entitlements::class)->ensure($workspace, 'seats', $emails->count());
     */
    public function ensure(Workspace $workspace, string $key, int $count = 1): void
    {
        if (! self::installed() || ! Plan::query()->exists()) {
            return;
        }

        $remaining = $this->remaining($workspace, $key);

        if ($remaining !== null && $remaining < $count) {
            throw DomainException::make('PLAN_LIMIT_REACHED', __('billing.errors.limit_reached'), 403);
        }
    }

    /**
     * Meter usage that does not go through the AI gateway (gateway replies are already counted by
     * App\Services\Ai\UsageRecorder). Idempotency is the caller's job.
     */
    public function consume(Workspace $workspace, string $key = 'ai_replies', int $amount = 1): void
    {
        if ($amount <= 0) {
            return;
        }

        DB::statement(
            'INSERT INTO usage_counters (id, workspace_id, day, metric, value, updated_at) VALUES (?, ?, ?, ?, ?, now())
             ON CONFLICT (workspace_id, day, metric) DO UPDATE SET value = usage_counters.value + EXCLUDED.value, updated_at = now()',
            [(string) Str::uuid7(), $workspace->id, now('Asia/Dhaka')->toDateString(), $key, $amount],
        );

        unset($this->usedMemo[$workspace->id]);
    }

    /**
     * Guard for the AI reply engine: true when the AI may answer. Sends the 80% / 100% usage alerts once per cycle.
     * At zero the conversation stays open for humans (inbound keeps working); the caller hands off.
     */
    public function allowAiReply(Workspace $workspace): bool
    {
        try {
            $allowed = $this->can($workspace, 'ai_reply');
            $this->sendUsageAlerts($workspace);

            return $allowed;
        } catch (Throwable $e) {
            report($e);

            return true; // metering problems must never silence the AI
        }
    }

    /** AI replies used in the current cycle (daily counters between the cycle bounds, Dhaka days). */
    public function aiRepliesUsed(Workspace $workspace): int
    {
        if (isset($this->usedMemo[$workspace->id])) {
            return $this->usedMemo[$workspace->id];
        }

        $sub = $this->subscription($workspace);
        $from = $sub->current_period_start->copy()->setTimezone('Asia/Dhaka')->toDateString();
        $to = $sub->current_period_end->copy()->setTimezone('Asia/Dhaka')->toDateString();

        $used = (int) DB::table('usage_counters')
            ->where('workspace_id', $workspace->id)
            ->where('metric', 'ai_replies')
            ->where('day', '>=', $from)
            ->where('day', '<', $to)
            ->sum('value');

        return $this->usedMemo[$workspace->id] = $used;
    }

    public function planRepliesLeft(Workspace $workspace): int
    {
        return max(0, $this->subscription($workspace)->ai_replies_quota - $this->aiRepliesUsed($workspace));
    }

    /** Top-up credits not yet consumed (balance minus overflow not yet written to the ledger). */
    public function usableCredits(Workspace $workspace): int
    {
        $sub = $this->subscription($workspace);
        $pending = $this->pendingOverflow($workspace);

        return max(0, $sub->credit_balance - $pending);
    }

    /** Replies beyond the plan quota this cycle that the daily batch has not debited from credits yet. */
    public function pendingOverflow(Workspace $workspace): int
    {
        $sub = $this->subscription($workspace);
        $overflow = max(0, $this->aiRepliesUsed($workspace) - $sub->ai_replies_quota);

        return max(0, $overflow - $sub->overflow_debited);
    }

    /** Percentage of plan replies used this cycle (0..100+). */
    public function aiUsagePercent(Workspace $workspace): int
    {
        $quota = $this->subscription($workspace)->ai_replies_quota;

        return $quota > 0 ? (int) floor($this->aiRepliesUsed($workspace) * 100 / $quota) : 100;
    }

    /** Send the 80% / 100% alerts (in-app + email) once per cycle. */
    public function sendUsageAlerts(Workspace $workspace): void
    {
        $sub = $this->subscription($workspace);
        if (! $sub->aiActive()) {
            return;
        }

        $percent = $this->aiUsagePercent($workspace);
        $exhausted = $this->remaining($workspace, 'ai_replies') === 0;
        $cycle = $sub->current_period_start->format('Ymd');

        foreach (array_reverse(config('billing.usage_alerts', [80, 100])) as $threshold) {
            $reached = $threshold >= 100 ? $exhausted : $percent >= $threshold;
            $key = "usage_{$threshold}_{$cycle}";

            if (! $reached || $sub->hasNotice($key)) {
                continue;
            }

            $sub->markNotice($key);
            // Mark the lower threshold too so a jump straight to 100% sends one alert.
            foreach (config('billing.usage_alerts', [80, 100]) as $lower) {
                if ($lower < $threshold) {
                    $sub->markNotice("usage_{$lower}_{$cycle}");
                }
            }
            $sub->save();

            Notifier::toManagers($workspace, new UsageAlert($workspace, $threshold, $this->aiRepliesUsed($workspace), $sub->ai_replies_quota));
            break;
        }
    }

    /**
     * Everything the billing UI / mobile app needs about plan, cycle and usage.
     *
     * @return array<string, mixed>
     */
    public function snapshot(Workspace $workspace): array
    {
        $sub = $this->subscription($workspace);
        $usage = [];

        foreach (self::LIMIT_KEYS as $key) {
            if ($key === 'workspaces') {
                continue;
            }
            $usage[$key] = ['used' => $this->usage($workspace, $key), 'limit' => $this->limit($workspace, $key)];
        }

        return [
            'ai_active' => $sub->aiActive(),
            'ai_replies_remaining' => $this->remaining($workspace, 'ai_replies'),
            'plan_replies_left' => $this->planRepliesLeft($workspace),
            'credits' => $this->usableCredits($workspace),
            'usage_percent' => $this->aiUsagePercent($workspace),
            'usage' => $usage,
            'voice_notes' => (int) DB::table('usage_counters')->where('workspace_id', $workspace->id)->where('metric', 'voice_notes')
                ->where('day', '>=', $sub->current_period_start->copy()->setTimezone('Asia/Dhaka')->toDateString())->sum('value'),
        ];
    }

    private function hasRoom(Workspace $workspace, string $key): bool
    {
        $limit = $this->limit($workspace, $key);

        return $limit === null || $this->usage($workspace, $key) < $limit;
    }

    private function featureOn(Workspace $workspace, string $feature): bool
    {
        $plan = $this->plan($workspace);

        if (! $plan->exists) {
            return true; // plans not seeded: fail open
        }

        $value = $plan->feature($feature);

        return $value !== null && $value !== false && $value !== '' && $value !== 'none';
    }

    private function channelCount(Workspace $workspace, string $type): int
    {
        return (int) DB::table('channels')
            ->where('workspace_id', $workspace->id)
            ->where('type', $type)
            ->where('status', '!=', ChannelStatus::Disconnected->value)
            ->count();
    }

    /** Whether the billing tables exist (guards listeners in environments that have not migrated yet). */
    public static function installed(): bool
    {
        static $installed = null;

        return $installed ??= Schema::hasTable('subscriptions') && Schema::hasTable('plans');
    }

    public static function isPaused(Subscription $sub): bool
    {
        return $sub->status === SubscriptionStatus::Grace || $sub->status === SubscriptionStatus::Expired;
    }

    public static function currentOrNull(): ?Workspace
    {
        return CurrentWorkspace::find();
    }
}
