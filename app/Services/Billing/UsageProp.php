<?php

declare(strict_types=1);

namespace App\Services\Billing;

use App\Models\Workspace;
use Illuminate\Support\Facades\Cache;
use Throwable;

/**
 * The `usage` shared Inertia prop (shell usage chip + sidebar plan chip), cached 30 seconds per workspace:
 * { used, limit, remaining, plan, plan_name, status, days_left, ai_active }.
 */
final class UsageProp
{
    /**
     * @return array{used: int, limit: int, remaining: int|null, plan: string, plan_name: string, status: string, days_left: int, ai_active: bool}|null
     */
    public static function forWorkspace(Workspace $workspace): ?array
    {
        if (! Entitlements::installed()) {
            return null;
        }

        try {
            return Cache::remember('billing:usage-prop:'.$workspace->id, 30, function () use ($workspace): array {
                $e = app(Entitlements::class);
                $sub = $e->subscription($workspace);

                return [
                    'used' => $e->aiRepliesUsed($workspace),
                    'limit' => $sub->ai_replies_quota,
                    'remaining' => $e->remaining($workspace, 'ai_replies'),
                    'plan' => $sub->plan_key,
                    'plan_name' => $e->plan($workspace)->name,
                    'status' => $sub->status->value,
                    'days_left' => $sub->daysLeft(),
                    'ai_active' => $sub->aiActive(),
                ];
            });
        } catch (Throwable $e) {
            report($e);

            return null;
        }
    }

    public static function forget(string $workspaceId): void
    {
        Cache::forget('billing:usage-prop:'.$workspaceId);
    }
}
