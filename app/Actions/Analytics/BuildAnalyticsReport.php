<?php

declare(strict_types=1);

namespace App\Actions\Analytics;

use App\Models\Workspace;
use App\Services\Analytics\Period;
use App\Services\Analytics\PlanAccess;
use App\Services\Analytics\Reports\AiReport;
use App\Services\Analytics\Reports\ConversationsReport;
use App\Services\Analytics\Reports\CostReport;
use App\Services\Analytics\Reports\OverviewReport;
use App\Services\Analytics\Reports\Report;
use App\Services\Analytics\Reports\SalesReport;
use App\Services\Analytics\Reports\TeamReport;

/**
 * Builds one analytics section (Figma 12 tabs) for a workspace and period. Shared by the web page and /api/v1.
 */
final class BuildAnalyticsReport
{
    /** @var array<string, class-string<Report>> */
    public const array SECTIONS = [
        'overview' => OverviewReport::class,
        'conversations' => ConversationsReport::class,
        'ai' => AiReport::class,
        'sales' => SalesReport::class,
        'team' => TeamReport::class,
        'cost' => CostReport::class,
    ];

    /**
     * @return array{section: string, period: array<string, mixed>, locked: bool, data: array<string, mixed>|null, generated_at: string}
     */
    public function handle(Workspace $workspace, string $section, Period $period): array
    {
        $class = self::SECTIONS[$section] ?? self::SECTIONS['overview'];
        $locked = $section === 'team' && ! PlanAccess::allows(PlanAccess::TEAM);

        return [
            'section' => $section,
            'period' => $period->toArray(),
            'locked' => $locked,
            'data' => $locked ? null : app($class)->build($workspace, $period),
            'generated_at' => now()->toIso8601String(),
        ];
    }

    /**
     * @param  array{preset?: string|null, from?: string|null, to?: string|null, compare?: bool|string|null, channels?: list<string>|string|null, agent_id?: string|null}  $input
     */
    public static function periodFor(Workspace $workspace, array $input): Period
    {
        return Period::fromInput($input, $workspace->timezone ?: 'Asia/Dhaka');
    }
}
