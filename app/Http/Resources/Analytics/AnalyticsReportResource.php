<?php

declare(strict_types=1);

namespace App\Http\Resources\Analytics;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * One analytics section: `{section, period, locked, data, generated_at}`. `data` holds raw numbers (money in poisha
 * `*_minor`, durations in seconds, percentages 0-100, dates Y-m-d in the workspace timezone or ISO-8601 instants);
 * KPIs share the shape `{value, previous, delta, delta_kind: pct|pts|abs, unit, lower_is_better, meta}`.
 *
 * @property array<string, mixed> $resource
 */
class AnalyticsReportResource extends JsonResource
{
    /**
     * @return array{section: string, period: array<string, mixed>, locked: bool, data: array<string, mixed>|null, generated_at: string}
     */
    public function toArray(Request $request): array
    {
        return [
            'section' => $this->resource['section'],
            'period' => $this->resource['period'],
            'locked' => $this->resource['locked'],
            'data' => $this->resource['data'],
            'generated_at' => $this->resource['generated_at'],
        ];
    }
}
