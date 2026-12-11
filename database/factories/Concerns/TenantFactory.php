<?php

declare(strict_types=1);

namespace Database\Factories\Concerns;

use App\Models\Workspace;
use App\Support\Tenancy\CurrentWorkspace;
use Closure;

/**
 * Tenant factories default to the current workspace (or a fresh one when none is set).
 * Use `->for($workspace)` to target a specific workspace.
 */
trait TenantFactory
{
    protected function workspaceId(): Closure
    {
        return static fn (): mixed => CurrentWorkspace::id() ?? Workspace::factory();
    }
}
