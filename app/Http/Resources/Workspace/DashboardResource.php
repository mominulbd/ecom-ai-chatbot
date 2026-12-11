<?php

declare(strict_types=1);

namespace App\Http\Resources\Workspace;

use App\Actions\Workspace\Dashboard\BuildDashboard;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Home dashboard read model (BuildDashboard). Money is in poisha (`*_minor`), durations in seconds,
 * percentages as 0–100 floats, dates as ISO-8601 / `YYYY-MM-DD` in the workspace time zone.
 *
 * @phpstan-import-type Dashboard from BuildDashboard
 *
 * @property Dashboard $resource
 */
class DashboardResource extends JsonResource
{
    /**
     * @return array{
     *     range: string,
     *     period: array{from: string, to: string, days: int},
     *     has_activity: bool,
     *     kpis: array<string, array<string, mixed>|null>,
     *     trend: list<array{date: string, ai: int, human: int}>,
     *     trend_summary: array<string, mixed>,
     *     usage: array<string, mixed>,
     *     channels: array{rows: list<array<string, mixed>>, total: array<string, mixed>},
     *     channel_health: list<array<string, mixed>>,
     *     automations: list<array<string, mixed>>,
     *     handoff_reasons: array{total: int, reasons: list<array{reason: string, count: int}>},
     *     waiting: array{count: int, items: list<array<string, mixed>>},
     *     recent_orders: list<array<string, mixed>>,
     *     insights: list<array{key: string, params: array<string, mixed>, href: string}>,
     * }
     */
    public function toArray(Request $request): array
    {
        return $this->resource;
    }
}
