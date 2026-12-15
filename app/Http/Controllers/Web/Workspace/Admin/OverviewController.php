<?php

declare(strict_types=1);

namespace App\Http\Controllers\Web\Workspace\Admin;

use App\Enums\Channels\WaitlistStatus;
use App\Enums\ChannelStatus;
use App\Http\Resources\Workspace\Admin\AuditLogResource;
use App\Models\AuditLog;
use App\Models\WhatsappWaitlistEntry;
use App\Services\Channels\WhatsAppSlots;
use App\Services\Platform\Incident;
use App\Services\Platform\SystemHealth;
use App\Services\Workspace\AdminStats;
use App\Support\Platform\PlatformSetting;
use Carbon\CarbonInterface;
use Illuminate\Database\Query\Builder as QueryBuilder;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;
use Inertia\Response;

/**
 * Admin console overview (Figma 33:14414): KPIs, active incident, WhatsApp onboarding slots,
 * channel disconnects (24 h) and the system status card (System health snapshot, deferred).
 */
class OverviewController extends AdminController
{
    public function __invoke(WhatsAppSlots $slots, SystemHealth $health): Response
    {
        return $this->render('admin/overview', [
            ...AdminStats::overview(),
            'fx_bdt_per_usd' => (float) PlatformSetting::get('fx.bdt_per_usd', AdminStats::BDT_PER_USD),
            'recent_activity' => AdminStats::platform(fn () => AuditLogResource::collection(
                AuditLog::query()->with(['actor:id,name,email,is_platform_admin', 'workspace:id,name'])
                    ->where('actor_type', 'platform_admin')
                    ->where('action', '!=', 'impersonation.page_view')
                    ->latest('created_at')->limit(5)->get(),
            )->resolve()),
            'channel_disconnects' => AdminStats::platform(fn (): array => self::channelDisconnects()),
            'whatsapp_slots' => AdminStats::platform(fn (): array => self::whatsappSlots($slots)),
            'incident' => self::incident(),
            // Live checks probe Redis/SSR/Reverb (cached 30 s): loaded after the first paint.
            'system_health' => Inertia::defer(fn (): array => self::systemHealth($health)),
        ]);
    }

    /**
     * Channels that disconnected or broke (needs reconnect / error) in the last 24 h vs the 24 h before.
     *
     * @return array{last_24h: int, prev_24h: int}
     */
    private static function channelDisconnects(): array
    {
        $count = function (CarbonInterface $from, CarbonInterface $to): int {
            return DB::table('channels')->where(fn (QueryBuilder $q) => $q
                ->whereBetween('disconnected_at', [$from, $to])
                ->orWhere(fn (QueryBuilder $q) => $q
                    ->whereNull('disconnected_at')
                    ->whereIn('status', [ChannelStatus::NeedsReauth->value, ChannelStatus::Error->value])
                    ->whereBetween('last_error_at', [$from, $to])))
                ->count();
        };

        $now = now();

        return [
            'last_24h' => $count($now->copy()->subDay(), $now),
            'prev_24h' => $count($now->copy()->subDays(2), $now->copy()->subDay()),
        ];
    }

    /**
     * Figma "WhatsApp onboarding slots" card: rolling 7-day usage against the Meta cap.
     *
     * @return array{used: int, cap: int, reserved: int, free: int, waitlist: int, next_free_at: string|null, next_tier: int}
     */
    private static function whatsappSlots(WhatsAppSlots $slots): array
    {
        return [
            'used' => $slots->used(),
            'cap' => $slots->cap(),
            'reserved' => $slots->reserved(),
            'free' => $slots->free(),
            'waitlist' => WhatsappWaitlistEntry::query()->where('status', WaitlistStatus::Waiting->value)->count(),
            'next_free_at' => $slots->nextFreeAt()?->toIso8601String(),
            'next_tier' => WhatsAppSlots::NEXT_TIER,
        ];
    }

    /**
     * Active platform incident for the top banner (Figma "Incident INC-0142 · …").
     *
     * @return array{code: string, title: string, severity: string, message: string|null, started_at: string, show_banner: bool}|null
     */
    private static function incident(): ?array
    {
        $incident = Incident::current();

        return $incident === null ? null : [
            'code' => $incident->code(),
            'title' => (string) $incident->title,
            'severity' => $incident->severity->value,
            'message' => $incident->message_en,
            'started_at' => $incident->started_at->toIso8601String(),
            'show_banner' => (bool) $incident->show_banner,
        ];
    }

    /**
     * Compact System health snapshot for the "System status" card.
     *
     * @return array{overall: string, checked_at: string|null, services: list<array{key: string, name: string, metric: string, status: string}>}
     */
    private static function systemHealth(SystemHealth $health): array
    {
        $snapshot = $health->snapshot();
        $keep = ['web', 'webhooks', 'ai_replies', 'outbound', 'database', 'redis', 'horizon'];

        /** @var list<array{key: string, name: string, metric: string, status: string}> $services */
        $services = array_values(array_map(
            fn (array $s): array => ['key' => $s['key'], 'name' => $s['name'], 'metric' => $s['metric'], 'status' => $s['status']],
            array_filter($snapshot['services'] ?? [], fn (array $s): bool => in_array($s['key'], $keep, true)),
        ));

        return [
            'overall' => (string) ($snapshot['overall'] ?? 'unknown'),
            'checked_at' => $snapshot['checked_at'] ?? null,
            'services' => $services,
        ];
    }
}
