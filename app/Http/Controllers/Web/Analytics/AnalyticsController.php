<?php

declare(strict_types=1);

namespace App\Http\Controllers\Web\Analytics;

use App\Actions\Analytics\BuildAnalyticsReport;
use App\Actions\Analytics\ExportAnalyticsCsv;
use App\Http\Controllers\Controller;
use App\Http\Requests\Analytics\AnalyticsFilterRequest;
use App\Http\Requests\Analytics\ExportAnalyticsRequest;
use App\Http\Resources\Analytics\AnalyticsReportResource;
use App\Services\Analytics\PlanAccess;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\Str;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;
use Throwable;

/**
 * Figma 12 Analytics. The report is a deferred prop so the page renders its skeleton (Figma 40:12507) first; a
 * failed report comes back as `{error: {code, request_id}}` for the partial-error state (40:12970).
 */
class AnalyticsController extends Controller
{
    public function show(AnalyticsFilterRequest $request, BuildAnalyticsReport $build, string $section = 'overview'): Response
    {
        abort_unless(isset(BuildAnalyticsReport::SECTIONS[$section]), 404);

        $workspace = CurrentWorkspace::get();
        $period = BuildAnalyticsReport::periodFor($workspace, $request->filters($section === 'cost' ? 'month' : null));

        return Inertia::render('analytics/index', [
            'section' => $section,
            'filters' => $period->toArray(),
            'report' => Inertia::defer(function () use ($build, $workspace, $section, $period) {
                try {
                    return AnalyticsReportResource::make($build->handle($workspace, $section, $period))->resolve();
                } catch (Throwable $e) {
                    report($e);
                    $id = 'req_'.Str::lower(Str::random(6));
                    Log::warning('analytics.report_failed', ['request_id' => $id, 'section' => $section]);

                    return ['error' => ['code' => 'ERR-ANL-500', 'request_id' => $id]];
                }
            }),
            'can' => ['export' => PlanAccess::allows(PlanAccess::EXPORT), 'team' => PlanAccess::allows(PlanAccess::TEAM)],
            'exportReports' => ExportAnalyticsCsv::REPORTS,
            'links' => collect([
                'plans' => 'billing.plans',
                'tutorials' => 'workspace.tutorials.index',
                'channels' => 'channels.index',
            ])->map(fn (string $name) => Route::has($name) ? route($name, absolute: false) : null)->all(),
        ]);
    }

    public function export(ExportAnalyticsRequest $request, ExportAnalyticsCsv $export): StreamedResponse
    {
        $workspace = CurrentWorkspace::get();

        return $export->handle($workspace, (string) $request->validated('report'), BuildAnalyticsReport::periodFor($workspace, $request->filters()));
    }
}
