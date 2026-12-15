<?php

declare(strict_types=1);

namespace App\Http\Controllers\Web\Platform;

use App\Http\Controllers\Web\Workspace\Admin\AdminController;
use App\Http\Resources\Platform\IncidentResource;
use App\Models\PlatformIncident;
use App\Services\Platform\HealthHistory;
use App\Services\Platform\SystemHealth;
use App\Services\Workspace\AdminStats;
use Illuminate\Http\RedirectResponse;
use Inertia\Response;

/**
 * Admin → System health (spec §6.3 #20, Figma Degraded 37:48872 / Incident 37:49542): status per
 * service, queues, LLM providers + fallback, third-party dependencies, uptime and the incident banner.
 */
class SystemHealthController extends AdminController
{
    public function index(SystemHealth $health, HealthHistory $history): Response
    {
        return AdminStats::platform(function () use ($health, $history): Response {
            $snapshot = $health->snapshot();
            $uptime = $history->uptime(30);
            $series = $history->series();

            $snapshot['services'] = array_map(fn (array $s): array => [
                ...$s,
                'uptime_30d' => $uptime[$s['key']] ?? null,
                'spark' => $series[$s['key']] ?? [],
            ], $snapshot['services']);

            $active = PlatformIncident::query()->active()
                ->with(['declaredBy:id,name', 'updates.user:id,name'])->latest('started_at')->first();

            return $this->render('admin/system/index', [
                'health' => $snapshot,
                'history' => $history->days(90),
                'incident' => $active ? IncidentResource::make($active)->resolve() : null,
                'recent_incidents' => IncidentResource::collection(
                    PlatformIncident::query()->where('status', PlatformIncident::RESOLVED)
                        ->latest('started_at')->limit(5)->get(),
                )->resolve(),
                'links' => $this->links(),
            ]);
        });
    }

    /**
     * Re-run every check now (drops the 30 s cache).
     */
    public function refresh(SystemHealth $health): RedirectResponse
    {
        $health->snapshot(refresh: true);

        return back()->with('toast', __('system_health.refreshed'));
    }

    /**
     * @return array<string, string|null>
     */
    private function links(): array
    {
        $out = [];
        foreach (['grafana', 'sentry', 'horizon', 'runbooks', 'status_page'] as $key) {
            $value = config("admin_links.{$key}") ?? config("admin_links.{$key}_url") ?? config("system_health.links.{$key}");
            $out[$key] = filled($value) ? (string) $value : null;
        }

        return $out;
    }
}
