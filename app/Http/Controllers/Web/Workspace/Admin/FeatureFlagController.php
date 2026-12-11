<?php

declare(strict_types=1);

namespace App\Http\Controllers\Web\Workspace\Admin;

use App\Actions\Workspace\Admin\SaveFeatureFlag;
use App\Actions\Workspace\Admin\SetFlagOverride;
use App\Http\Requests\Workspace\Admin\SetFlagOverrideRequest;
use App\Http\Requests\Workspace\Admin\StoreFeatureFlagRequest;
use App\Http\Requests\Workspace\Admin\UpdateFeatureFlagRequest;
use App\Http\Resources\Workspace\Admin\FeatureFlagResource;
use App\Models\FeatureFlag;
use App\Models\User;
use App\Models\Workspace;
use App\Services\Workspace\AdminStats;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Arr;
use Inertia\Response;

/**
 * Feature flags editor (Figma 36:68488): kill switches, global enable + % rollout, per-tenant overrides.
 */
class FeatureFlagController extends AdminController
{
    public function index(Request $request): Response
    {
        return AdminStats::platform(fn (): Response => $this->render('admin/flags/index', [
            'flags' => FeatureFlagResource::collection(
                FeatureFlag::query()->with(['updatedBy:id,name', 'overrides.workspace:id,name'])
                    ->when(filled($request->query('q')), fn ($q) => $q->where(fn ($w) => $w
                        ->where('key', 'ilike', '%'.$request->query('q').'%')->orWhere('description', 'ilike', '%'.$request->query('q').'%')))
                    ->orderByDesc('is_kill_switch')->orderBy('key')->get(),
            )->resolve(),
            'filters' => (object) $request->only(['q']),
            'tenants' => Workspace::query()->orderBy('name')->limit(500)->get(['id', 'name'])
                ->map(fn (Workspace $w): array => ['id' => $w->id, 'name' => $w->name]),
        ]));
    }

    public function store(StoreFeatureFlagRequest $request, SaveFeatureFlag $action): RedirectResponse
    {
        /** @var User $user */
        $user = $request->user();
        $flag = $action->handle(null, $user, $request->validated());

        return back()->with('toast', __('admin.flags.created', ['key' => $flag->key]));
    }

    public function update(UpdateFeatureFlagRequest $request, FeatureFlag $flag, SaveFeatureFlag $action): RedirectResponse
    {
        /** @var User $user */
        $user = $request->user();
        $action->handle($flag, $user, Arr::except($request->validated(), ['reason']), $request->validated('reason'));

        return back()->with('toast', __('admin.flags.saved', ['key' => $flag->key]));
    }

    public function override(SetFlagOverrideRequest $request, FeatureFlag $flag, SetFlagOverride $action): RedirectResponse
    {
        /** @var User $user */
        $user = $request->user();
        $workspace = Workspace::query()->whereKey($request->validated('workspace_id'))->firstOrFail();
        $enabled = $request->validated('enabled');

        $action->handle($flag, $workspace, $user, $enabled === null ? null : (bool) $enabled, $request->validated('reason'));

        return back()->with('toast', __('admin.flags.override_saved', ['key' => $flag->key, 'name' => $workspace->name]));
    }
}
