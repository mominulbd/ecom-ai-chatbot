<?php

declare(strict_types=1);

namespace App\Jobs\Middleware;

use App\Models\Workspace;
use App\Support\Tenancy\CurrentWorkspace;
use Closure;

/**
 * Runs a job inside `CurrentWorkspace::runAs($job->workspaceId)`. A deleted workspace drops the job.
 */
final class WithWorkspaceContext
{
    public function handle(object $job, Closure $next): mixed
    {
        $workspaceId = $job->workspaceId ?? null;

        if (! is_string($workspaceId) || $workspaceId === '') {
            return $next($job);
        }

        $exists = Workspace::query()->whereKey($workspaceId)->exists();
        if (! $exists) {
            if (method_exists($job, 'delete')) {
                $job->delete();
            }

            return null;
        }

        return CurrentWorkspace::runAs($workspaceId, static fn (): mixed => $next($job));
    }
}
