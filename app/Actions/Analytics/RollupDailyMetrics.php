<?php

declare(strict_types=1);

namespace App\Actions\Analytics;

use App\Models\Workspace;
use App\Services\Analytics\DailyMetrics;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * Stores the live daily counters of finished local days in `analytics_daily_metrics` (idempotent: the day's rows
 * are replaced). Today is never marked rolled, so it is always computed live.
 */
final class RollupDailyMetrics
{
    public function __construct(private readonly DailyMetrics $metrics) {}

    /**
     * Roll the $days finished days before today (workspace-local). Returns the number of days written.
     */
    public function handle(Workspace $workspace, int $days = 2, ?CarbonImmutable $now = null): int
    {
        $tz = $workspace->timezone ?: 'Asia/Dhaka';
        $today = ($now ?? CarbonImmutable::now())->setTimezone($tz)->startOfDay();
        $to = $today->subDay();
        $from = $today->subDays(max(1, $days));

        $data = $this->metrics->compute((string) $workspace->id, $from, $to, $tz);
        $written = 0;

        for ($day = $from; $day->lessThanOrEqualTo($to); $day = $day->addDay()) {
            $key = $day->format('Y-m-d');
            $rows = [];
            $stamp = now();

            foreach ($data[$key] ?? [] as $channel => $metrics) {
                foreach ($metrics as $metric => $value) {
                    if ($value === 0) {
                        continue;
                    }
                    $rows[] = $this->row($workspace->id, $key, $channel, $metric, $value, $stamp);
                }
            }
            $rows[] = $this->row($workspace->id, $key, 'all', DailyMetrics::ROLLED, 1, $stamp);

            DB::transaction(function () use ($workspace, $key, $rows): void {
                DB::table('analytics_daily_metrics')->where('workspace_id', $workspace->id)->where('day', $key)->delete();
                foreach (array_chunk($rows, 500) as $chunk) {
                    DB::table('analytics_daily_metrics')->insert($chunk);
                }
            });
            $written++;
        }

        return $written;
    }

    /**
     * @return array<string, mixed>
     */
    private function row(string $workspaceId, string $day, string $channel, string $metric, int $value, mixed $stamp): array
    {
        return [
            'id' => (string) Str::uuid7(),
            'workspace_id' => $workspaceId,
            'day' => $day,
            'channel' => $channel,
            'metric' => $metric,
            'value' => $value,
            'updated_at' => $stamp,
        ];
    }
}
