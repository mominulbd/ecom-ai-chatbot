<?php

declare(strict_types=1);

namespace App\Console\Commands\Billing;

use App\Actions\Billing\RunLifecycle;
use App\Models\Workspace;
use Illuminate\Console\Command;
use Throwable;

/**
 * Billing lifecycle for every workspace: trial → free, pass end → grace → free, 30-day cycle rollover,
 * T-3/T-1/T-0 reminders and 80%/100% usage alerts. `--settle` also writes the daily AI-reply overflow batch
 * to the credit ledger (scheduled at 11:58 PM Asia/Dhaka).
 */
class RunBillingLifecycle extends Command
{
    protected $signature = 'billing:lifecycle {--settle : Write the daily AI-reply overflow batch to the credit ledger} {--workspace= : Only this workspace id}';

    protected $description = 'Advance subscriptions (trial, grace, free, cycles), send reminders and usage alerts';

    public function handle(RunLifecycle $lifecycle): int
    {
        $count = 0;

        (function () use ($lifecycle, &$count): void {
            Workspace::query()
                ->when($this->option('workspace'), fn ($q, $id) => $q->whereKey($id))
                ->orderBy('id')
                ->chunkById(200, function ($workspaces) use ($lifecycle, &$count): void {
                    foreach ($workspaces as $workspace) {
                        try {
                            $lifecycle->handle($workspace, (bool) $this->option('settle'));
                            $count++;
                        } catch (Throwable $e) {
                            report($e);
                            $this->error("{$workspace->id}: {$e->getMessage()}");
                        }
                    }
                });
        })();

        $this->info("Processed {$count} workspace(s).");

        return self::SUCCESS;
    }
}
