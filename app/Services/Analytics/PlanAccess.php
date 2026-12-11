<?php

declare(strict_types=1);

namespace App\Services\Analytics;

use App\Services\Billing\Entitlements;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Support\Facades\Gate;
use Throwable;

/**
 * Plan gating for analytics, delegated to the BILLING domain's `billing.feature` gate. A feature is allowed when the
 * gate grants the analytics key (`analytics_export` / `analytics_team`) or billing's own plan feature for it:
 * export ⇐ `csv_export`; team ⇐ `analytics` level `agent` (Pro only, per product plan §4.2). Without the gate everything is
 * allowed.
 */
final class PlanAccess
{
    public const string EXPORT = 'analytics_export';

    public const string TEAM = 'analytics_team';

    private const array TEAM_LEVELS = ['agent'];

    public static function allows(string $feature): bool
    {
        if (! self::gateDefined()) {
            return true;
        }

        if (Gate::allows('billing.feature', $feature)) {
            return true;
        }

        return match ($feature) {
            self::EXPORT => Gate::allows('billing.feature', 'csv_export'),
            self::TEAM => Gate::allows('billing.feature', 'analytics') && self::teamLevel(),
            default => false,
        };
    }

    public static function gateDefined(): bool
    {
        return Gate::has('billing.feature');
    }

    private static function teamLevel(): bool
    {
        $workspace = CurrentWorkspace::find();

        if ($workspace === null || ! class_exists(Entitlements::class)) {
            return false;
        }

        try {
            $plan = app(Entitlements::class)->plan($workspace);

            return ! $plan->exists || in_array($plan->feature('analytics'), self::TEAM_LEVELS, true);
        } catch (Throwable) {
            return false;
        }
    }
}
