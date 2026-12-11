<?php

declare(strict_types=1);

namespace App\Http\Resources\Workspace;

use App\Actions\Workspace\Dashboard\BuildDashboard;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Setup checklist: `steps[]` ({key, done, optional, minutes, href, tutorial_slug}), `completed`, `total`, `ai_replies` ({used, limit} this month, fallback when billing is absent).
 *
 * @phpstan-import-type Setup from BuildDashboard
 *
 * @property Setup $resource
 */
class DashboardSetupResource extends JsonResource
{
    /**
     * @return array{steps: list<array{key: string, done: bool, optional: bool, minutes: int, href: string, tutorial_slug: string|null}>, completed: int, total: int, ai_replies: array{used: int, limit: int}}
     */
    public function toArray(Request $request): array
    {
        return $this->resource;
    }
}
