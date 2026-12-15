<?php

declare(strict_types=1);

namespace App\Services\Platform;

use App\Enums\Platform\HealthStatus;
use App\Models\PlatformIncident;
use App\Services\Workspace\AdminStats;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Throwable;

/**
 * Per-day health sample rollup (`system_health_daily`) + short sparkline series in the cache.
 * Written once a minute by SchedulerHeartbeat; read by the System health page.
 */
final class HealthHistory
{
    /** Points kept per sparkline. */
    private const int SERIES_POINTS = 24;

    /**
     * @param  array<string, mixed>  $snapshot  SystemHealth::snapshot()
     */
    public function record(array $snapshot): void
    {
        /** @var list<array{key: string, status: string, value: float|null}> $services */
        $services = $snapshot['services'] ?? [];
        if ($services === []) {
            return;
        }

        $day = now(AdminStats::TZ)->toDateString();
        $values = [];
        $bindings = [];
        foreach ($services as $service) {
            $values[] = '(?, ?, 1, ?, ?, ?)';
            array_push($bindings, $day, $service['key'],
                (int) ($service['status'] === HealthStatus::Healthy->value),
                (int) ($service['status'] === HealthStatus::Degraded->value),
                (int) ($service['status'] === HealthStatus::Broken->value));
        }

        DB::statement('insert into system_health_daily (day, service, samples, healthy, degraded, broken) values '
            .implode(', ', $values)
            .' on conflict (day, service) do update set samples = system_health_daily.samples + 1,'
            .' healthy = system_health_daily.healthy + excluded.healthy,'
            .' degraded = system_health_daily.degraded + excluded.degraded,'
            .' broken = system_health_daily.broken + excluded.broken', $bindings);

        try {
            /** @var array<string, list<float>> $series */
            $series = Cache::get(SystemHealth::SERIES_KEY, []);
            foreach ($services as $service) {
                if ($service['value'] === null) {
                    continue;
                }
                $points = [...($series[$service['key']] ?? []), (float) $service['value']];
                $series[$service['key']] = array_slice($points, -self::SERIES_POINTS);
            }
            Cache::put(SystemHealth::SERIES_KEY, $series, now()->addDay());
        } catch (Throwable) {
            // Sparklines are cosmetic.
        }
    }

    /**
     * @return array<string, list<float>>
     */
    public function series(): array
    {
        try {
            /** @var array<string, list<float>> */
            return (array) Cache::get(SystemHealth::SERIES_KEY, []);
        } catch (Throwable) {
            return [];
        }
    }

    /**
     * Uptime % per service over the last N days ((samples − broken) / samples). Null = no samples.
     *
     * @return array<string, float|null>
     */
    public function uptime(int $days = 30): array
    {
        $rows = DB::table('system_health_daily')
            ->where('day', '>=', now(AdminStats::TZ)->subDays($days - 1)->toDateString())
            ->groupBy('service')
            ->selectRaw('service, sum(samples) as samples, sum(broken) as broken')
            ->get();

        $out = [];
        foreach ($rows as $row) {
            $samples = (int) $row->samples;
            $out[(string) $row->service] = $samples > 0 ? round(($samples - (int) $row->broken) / $samples * 100, 2) : null;
        }

        return $out;
    }

    /**
     * Platform uptime for the last 90 days, one bar per day (oldest first):
     * ok | minor (degraded or < 1 % broken samples) | major | none (no samples).
     *
     * @return array{days: list<array{date: string, state: string, uptime: float|null}>, overall: float|null, incidents: int}
     */
    public function days(int $days = 90): array
    {
        $today = CarbonImmutable::now(AdminStats::TZ)->startOfDay();
        $from = $today->subDays($days - 1);

        $rows = DB::table('system_health_daily')
            ->where('day', '>=', $from->toDateString())
            ->groupBy('day')
            ->selectRaw('day, sum(samples) as samples, sum(degraded) as degraded, sum(broken) as broken')
            ->get()
            ->keyBy(fn ($r): string => substr((string) $r->day, 0, 10));

        $list = [];
        $samples = 0;
        $broken = 0;
        for ($d = $from; $d->lte($today); $d = $d->addDay()) {
            $row = $rows->get($d->toDateString());
            $s = (int) ($row->samples ?? 0);
            $b = (int) ($row->broken ?? 0);
            $g = (int) ($row->degraded ?? 0);
            $samples += $s;
            $broken += $b;

            $list[] = [
                'date' => $d->toDateString(),
                'state' => match (true) {
                    $s === 0 => 'none',
                    $b / $s >= 0.01 => 'major',
                    $b > 0 || $g / $s >= 0.05 => 'minor',
                    default => 'ok',
                },
                'uptime' => $s > 0 ? round(($s - $b) / $s * 100, 2) : null,
            ];
        }

        $incidents = PlatformIncident::query()->where('started_at', '>=', $from->utc())->count();

        return [
            'days' => $list,
            'overall' => $samples > 0 ? round(($samples - $broken) / $samples * 100, 2) : null,
            'incidents' => $incidents,
        ];
    }
}
