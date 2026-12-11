<?php

declare(strict_types=1);

namespace App\Models\Concerns;

use App\Models\Workspace;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use LogicException;

/**
 * Tenant model: global scope on `workspace_id` = CurrentWorkspace::id() and auto-fill on create.
 *
 * - Creating without a workspace_id and without a current workspace throws.
 * - Creating a row for a different workspace than the current one throws (unless bypassed).
 * - Admin/platform code: wrap in CurrentWorkspace::bypass() or CurrentWorkspace::runAs().
 *
 * @mixin Model
 */
trait BelongsToWorkspace
{
    public static function bootBelongsToWorkspace(): void
    {
        static::addGlobalScope(new WorkspaceScope);

        static::creating(static function (Model $model): void {
            $current = CurrentWorkspace::id();

            if (blank($model->getAttribute('workspace_id'))) {
                if ($current === null) {
                    throw new LogicException(sprintf('Cannot create %s without a workspace: set CurrentWorkspace or pass workspace_id.', $model::class));
                }

                $model->setAttribute('workspace_id', $current);

                return;
            }

            if ($current !== null && ! CurrentWorkspace::isBypassed() && $model->getAttribute('workspace_id') !== $current) {
                throw new LogicException(sprintf('Refusing to create %s for another workspace than the current one.', $model::class));
            }
        });
    }

    /**
     * @return BelongsTo<Workspace, $this>
     */
    public function workspace(): BelongsTo
    {
        return $this->belongsTo(Workspace::class);
    }

    /**
     * Query a specific workspace explicitly (admin / platform code).
     *
     * @param  Builder<static>  $query
     * @return Builder<static>
     */
    public function scopeForWorkspace(Builder $query, Workspace|string $workspace): Builder
    {
        $id = $workspace instanceof Workspace ? $workspace->getKey() : $workspace;

        return $query->withoutGlobalScope(WorkspaceScope::class)->where($this->qualifyColumn('workspace_id'), $id);
    }
}
