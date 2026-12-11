<?php

declare(strict_types=1);

namespace App\Console\Commands;

use App\Actions\Analytics\RollupDailyMetrics;
use App\Models\Workspace;
use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;

/**
 * Stores daily analytics counters for finished days (workspace-local). Scheduled hourly for the last 2 days and nightly
 * for the last 7 (late status changes); run `--days=30` after seeding or importing history.
 */
#[Signature('analytics:rollup {--days=2 : Finished days before today to (re)compute} {--workspace= : Only this workspace id}')]
#[Description('Roll up daily analytics metrics (conversations, messages, orders, comments, AI usage)')]
final class AnalyticsRollup extends Command
{
    public function handle(RollupDailyMetrics $rollup): int
    {
        $days = max(1, (int) $this->option('days'));
        $query = Workspace::query()->orderBy('created_at');

        if ($id = $this->option('workspace')) {
            $query->whereKey($id);
        }

        $count = 0;
        foreach ($query->cursor() as $workspace) {
            $rollup->handle($workspace, $days);
            $count++;
        }

        $this->components->info("Rolled up {$days} day(s) for {$count} workspace(s).");

        return self::SUCCESS;
    }
}
