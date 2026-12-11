<?php

declare(strict_types=1);

namespace App\Http\Controllers\Web\Workspace;

use App\Actions\Workspace\Dashboard\BuildDashboard;
use App\Http\Controllers\Controller;
use App\Http\Requests\Workspace\DashboardRequest;
use App\Http\Resources\Workspace\DashboardResource;
use App\Http\Resources\Workspace\DashboardSetupResource;
use App\Support\Tenancy\CurrentWorkspace;
use Inertia\Inertia;
use Inertia\Response;

/**
 * Home dashboard (Figma 03 Dashboard). The setup checklist loads eagerly; the stats are a deferred prop so
 * the page paints immediately with the loading skeleton (Figma 33:98575).
 */
class DashboardController extends Controller
{
    public function __invoke(DashboardRequest $request, BuildDashboard $dashboard): Response
    {
        $workspace = CurrentWorkspace::get();
        $range = $request->range();

        return Inertia::render('workspace/dashboard', [
            'range' => $range,
            'has_activity' => $dashboard->hasActivity($workspace),
            'setup' => DashboardSetupResource::make($dashboard->setup($workspace))->resolve($request),
            'stats' => Inertia::defer(fn (): array => DashboardResource::make($dashboard->handle($workspace, $range))->resolve($request)),
        ]);
    }
}
