<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Analytics;

use App\Actions\Analytics\BuildAnalyticsReport;
use App\Actions\Analytics\ExportAnalyticsCsv;
use App\Http\Controllers\Controller;
use App\Http\Requests\Analytics\AnalyticsFilterRequest;
use App\Http\Requests\Analytics\ExportAnalyticsRequest;
use App\Http\Resources\Analytics\AnalyticsReportResource;
use App\Support\Tenancy\CurrentWorkspace;
use Symfony\Component\HttpFoundation\StreamedResponse;

/**
 * Analytics metrics for the mobile app: the same sections and numbers as the web Analytics page (Figma 12).
 * Owners and admins only. Period params: `preset` (today|7d|30d|90d|month) or `from`+`to` (Y-m-d, workspace
 * timezone, inclusive), `compare`, `channels[]`.
 *
 * @tags Analytics
 */
class AnalyticsController extends Controller
{
    /**
     * Overview: 8 KPIs, daily conversations vs the previous period, channel mix, busy-hours heatmap, comment funnel,
     * top products from chat and AI suggestions.
     */
    public function overview(AnalyticsFilterRequest $request, BuildAnalyticsReport $build): AnalyticsReportResource
    {
        return $this->section('overview', $request, $build);
    }

    /**
     * Conversations: KPIs, weekly volume by channel, status breakdown, top intents, first-response histogram,
     * message types.
     */
    public function conversations(AnalyticsFilterRequest $request, BuildAnalyticsReport $build): AnalyticsReportResource
    {
        return $this->section('conversations', $request, $build);
    }

    /**
     * AI performance: resolution vs hand-off per day (80 % goal), hand-off reasons, unanswered questions, feedback.
     */
    public function ai(AnalyticsFilterRequest $request, BuildAnalyticsReport $build): AnalyticsReportResource
    {
        return $this->section('ai', $request, $build);
    }

    /**
     * Sales & attribution: revenue, orders, AOV, lead conversion, post → comment → DM → order funnel, top posts,
     * revenue by channel, orders by status and COD success.
     */
    public function sales(AnalyticsFilterRequest $request, BuildAnalyticsReport $build): AnalyticsReportResource
    {
        return $this->section('sales', $request, $build);
    }

    /**
     * Team: KPIs, agent leaderboard with an AI row, hourly hand-offs vs agents online, coaching tips.
     * `locked: true` (and `data: null`) when the plan does not include team analytics.
     */
    public function team(AnalyticsFilterRequest $request, BuildAnalyticsReport $build): AnalyticsReportResource
    {
        return $this->section('team', $request, $build);
    }

    /**
     * Cost & usage: AI replies this billing cycle vs quota with a run-out forecast, cost per reply, usage by feature,
     * cost and tokens per AI provider, WhatsApp numbers with estimated Meta fees. Defaults to `preset=month`.
     */
    public function cost(AnalyticsFilterRequest $request, BuildAnalyticsReport $build): AnalyticsReportResource
    {
        return $this->section('cost', $request, $build, 'month');
    }

    /**
     * Download one analytics table as CSV (UTF-8 with BOM). 403 `PLAN_FEATURE_LOCKED` when the plan has no export.
     */
    public function export(ExportAnalyticsRequest $request, ExportAnalyticsCsv $export): StreamedResponse
    {
        $workspace = CurrentWorkspace::get();

        return $export->handle($workspace, (string) $request->validated('report'), BuildAnalyticsReport::periodFor($workspace, $request->filters()));
    }

    private function section(string $section, AnalyticsFilterRequest $request, BuildAnalyticsReport $build, ?string $preset = null): AnalyticsReportResource
    {
        $workspace = CurrentWorkspace::get();

        return AnalyticsReportResource::make($build->handle($workspace, $section, BuildAnalyticsReport::periodFor($workspace, $request->filters($preset))));
    }
}
