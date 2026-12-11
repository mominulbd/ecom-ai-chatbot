<?php

declare(strict_types=1);

namespace App\Actions\Channels;

use App\Enums\ChannelType;
use App\Models\Channel;
use App\Models\Workspace;
use App\Services\Billing\Entitlements;
use App\Services\Channels\ChannelHealth;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/**
 * Data for the channels overview (Figma 11 Channels / List 37:47850): live channels with today's message
 * count + sparkline (8 three-hour buckets, Asia/Dhaka), KPI counts and plan usage per channel kind.
 */
final class ChannelOverview
{
    public const string TZ = 'Asia/Dhaka';

    /**
     * @return Collection<int, Channel>
     */
    public function channels(): Collection
    {
        $channels = Channel::query()->with('connectedBy')->whereNull('disconnected_at')
            ->where('type', '!=', ChannelType::Tiktok->value)
            // Figma 37:47850 lists by connection order (broken rows stay in place; the banner calls them out).
            ->orderBy('connected_at')->get();
        $stats = $this->stats($channels);
        foreach ($channels as $c) {
            $c->setAttribute('stats', $stats[$c->id] ?? ['today' => 0, 'spark' => array_fill(0, 8, 0)]);
        }

        return $channels;
    }

    /**
     * @param  Collection<int, Channel>  $channels
     * @return array<string, array{today: int, spark: list<int>}>
     */
    private function stats(Collection $channels): array
    {
        if ($channels->isEmpty()) {
            return [];
        }
        $start = now(self::TZ)->startOfDay()->utc();
        $bucket = "floor(extract(hour from (%s at time zone 'Asia/Dhaka')) / 3)::int";
        $rows = DB::table('messages')->whereIn('channel_id', $channels->pluck('id'))->where('sent_at', '>=', $start)
            ->selectRaw('channel_id, '.sprintf($bucket, 'sent_at').' as b, count(*) as n')->groupBy('channel_id', 'b')->get()
            ->concat(DB::table('comments')->whereIn('channel_id', $channels->pluck('id'))->where('commented_at', '>=', $start)
                ->selectRaw('channel_id, '.sprintf($bucket, 'commented_at').' as b, count(*) as n')->groupBy('channel_id', 'b')->get());

        $today = [];
        $buckets = [];
        foreach ($channels as $c) {
            $today[$c->id] = 0;
            $buckets[$c->id] = array_fill(0, 8, 0);
        }
        foreach ($rows as $r) {
            if (! isset($today[$r->channel_id])) {
                continue;
            }
            $today[$r->channel_id] += (int) $r->n;
            $buckets[$r->channel_id][min(7, (int) $r->b)] += (int) $r->n;
        }

        $out = [];
        foreach ($today as $id => $n) {
            $out[$id] = ['today' => $n, 'spark' => array_values($buckets[$id])];
        }

        return $out;
    }

    /**
     * @param  Collection<int, Channel>  $channels
     * @return array{connected: int, healthy: int, warning: int, broken: int}
     */
    public function kpis(Collection $channels): array
    {
        $states = $channels->map(static fn (Channel $c) => ChannelHealth::summary($c)['state']);

        return [
            'connected' => $channels->count(),
            'healthy' => $states->filter(static fn ($s) => $s === ChannelHealth::HEALTHY)->count(),
            'warning' => $states->filter(static fn ($s) => $s === ChannelHealth::WARNING)->count(),
            'broken' => $states->filter(static fn ($s) => $s === ChannelHealth::BROKEN)->count(),
        ];
    }

    /**
     * Plan usage per kind (null limit = unlimited).
     *
     * @return array{plan: ?string, fb_pages: array{used: int, limit: ?int}, ig_accounts: array{used: int, limit: ?int}, wa_numbers: array{used: int, limit: ?int}}
     */
    public function usage(Workspace $workspace): array
    {
        $count = static fn (string $type) => Channel::query()->where('type', $type)->whereNull('disconnected_at')->count();
        $used = ['fb_pages' => $count('messenger'), 'ig_accounts' => $count('instagram'), 'wa_numbers' => $count('whatsapp')];
        $plan = null;
        $limits = ['fb_pages' => null, 'ig_accounts' => null, 'wa_numbers' => null];
        if (class_exists(Entitlements::class)) {
            try {
                $e = app(Entitlements::class);
                $plan = $e->plan($workspace)->name ?? null;
                foreach ($limits as $k => $_) {
                    $limits[$k] = $e->limit($workspace, $k);
                }
            } catch (\Throwable $ex) {
                report($ex);
            }
        }

        return [
            'plan' => is_string($plan) ? $plan : null,
            'fb_pages' => ['used' => $used['fb_pages'], 'limit' => $limits['fb_pages']],
            'ig_accounts' => ['used' => $used['ig_accounts'], 'limit' => $limits['ig_accounts']],
            'wa_numbers' => ['used' => $used['wa_numbers'], 'limit' => $limits['wa_numbers']],
        ];
    }

    /**
     * Public Meta SDK settings for the connect flows (no secrets).
     *
     * @return array{app_id: ?string, graph_version: string, flb_config_id: ?string, wa_es_config_id: ?string, facebook: bool, instagram: bool, whatsapp: bool}
     */
    public static function metaConfig(): array
    {
        $appId = (string) config('services.meta.app_id') ?: null;
        $secret = (bool) config('services.meta.app_secret');

        return [
            'app_id' => $appId,
            'graph_version' => (string) config('services.meta.graph_version', 'v23.0'),
            'flb_config_id' => (string) config('services.meta.flb_config_id') ?: null,
            'wa_es_config_id' => (string) config('services.meta.wa_es_config_id') ?: null,
            'facebook' => $appId !== null && $secret,
            'instagram' => (bool) config('services.meta.instagram_app_id') && (bool) config('services.meta.instagram_app_secret'),
            'whatsapp' => $appId !== null && $secret && (bool) config('services.meta.wa_es_config_id'),
        ];
    }
}
