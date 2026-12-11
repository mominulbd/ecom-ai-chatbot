<?php

declare(strict_types=1);

namespace App\Models\Concerns;

use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Scope;

/**
 * Filters tenant models by the current workspace. Fails closed: no workspace and no bypass = no rows.
 *
 * @implements Scope<Model>
 */
final class WorkspaceScope implements Scope
{
    /**
     * @param  Builder<covariant Model>  $builder
     */
    public function apply(Builder $builder, Model $model): void
    {
        if (CurrentWorkspace::isBypassed()) {
            return;
        }

        $id = CurrentWorkspace::id();
        $column = $model->qualifyColumn('workspace_id');

        $id === null
            ? $builder->whereRaw('1 = 0')
            : $builder->where($column, $id);
    }
}
