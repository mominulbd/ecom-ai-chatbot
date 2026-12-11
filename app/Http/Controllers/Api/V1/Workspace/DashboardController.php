<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Workspace;

use App\Actions\Workspace\Dashboard\BuildDashboard;
use App\Http\Controllers\Controller;
use App\Http\Requests\Workspace\DashboardRequest;
use App\Http\Resources\Workspace\DashboardResource;
use App\Http\Resources\Workspace\DashboardSetupResource;
use App\Support\Tenancy\CurrentWorkspace;

/**
 * Home dashboard for the mobile app.
 *
 * @tags Dashboard
 */
class DashboardController extends Controller
{
    /**
     * Dashboard KPIs.
     *
     * KPI tiles with trends vs the previous period, AI-vs-human trend, AI usage, channel performance and
     * health, automations, handoff reasons, chats waiting on a human and recent orders. Any member.
     */
    public function show(DashboardRequest $request, BuildDashboard $dashboard): DashboardResource
    {
        return DashboardResource::make($dashboard->handle(CurrentWorkspace::get(), $request->range()));
    }

    /**
     * Setup checklist.
     *
     * The onboarding checklist steps (channels, products, delivery zones, AI persona, knowledge, test, team).
     */
    public function setup(DashboardRequest $request, BuildDashboard $dashboard): DashboardSetupResource
    {
        return DashboardSetupResource::make($dashboard->setup(CurrentWorkspace::get()));
    }
}
