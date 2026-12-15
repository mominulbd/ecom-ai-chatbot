<?php

declare(strict_types=1);

namespace App\Http\Controllers\Web\Platform;

use App\Actions\Platform\Incidents\DeclareIncident;
use App\Actions\Platform\Incidents\PostIncidentUpdate;
use App\Actions\Platform\Incidents\ResolveIncident;
use App\Actions\Platform\Incidents\SetIncidentBanner;
use App\Actions\Platform\Incidents\UpdateIncident;
use App\Http\Controllers\Controller;
use App\Http\Requests\Platform\PostIncidentUpdateRequest;
use App\Http\Requests\Platform\ResolveIncidentRequest;
use App\Http\Requests\Platform\SetIncidentBannerRequest;
use App\Http\Requests\Platform\StoreIncidentRequest;
use App\Http\Requests\Platform\UpdateIncidentRequest;
use App\Models\PlatformIncident;
use App\Models\User;
use Illuminate\Http\RedirectResponse;
use Illuminate\Support\Arr;

/**
 * Platform incidents (Admin → System health): declare, edit, post update, banner toggle, resolve.
 * Every change is audited (actor platform_admin).
 */
class IncidentController extends Controller
{
    public function store(StoreIncidentRequest $request, DeclareIncident $action): RedirectResponse
    {
        /** @var array{title: string, message_en: string, message_bn: string, severity: string, show_banner?: bool} $data */
        $data = Arr::except($request->validated(), ['reason']);
        $incident = $action->handle($this->actor($request->user()), $data, $request->validated('reason'));

        return to_route('admin.system.index')->with('toast', __('system_health.incident_declared', ['code' => $incident->code()]));
    }

    public function update(UpdateIncidentRequest $request, PlatformIncident $incident, UpdateIncident $action): RedirectResponse
    {
        /** @var array{title?: string, message_en?: string, message_bn?: string, severity?: string} $data */
        $data = Arr::except($request->validated(), ['reason']);
        $action->handle($incident, $this->actor($request->user()), $data, $request->validated('reason'));

        return back()->with('toast', __('system_health.incident_updated', ['code' => $incident->code()]));
    }

    public function post(PostIncidentUpdateRequest $request, PlatformIncident $incident, PostIncidentUpdate $action): RedirectResponse
    {
        $action->handle($incident, $this->actor($request->user()), (string) $request->validated('body'));

        return back()->with('toast', __('system_health.update_posted'));
    }

    public function banner(SetIncidentBannerRequest $request, PlatformIncident $incident, SetIncidentBanner $action): RedirectResponse
    {
        $show = $request->boolean('show_banner');
        $action->handle($incident, $this->actor($request->user()), $show, $request->validated('reason'));

        return back()->with('toast', __($show ? 'system_health.banner_on' : 'system_health.banner_off'));
    }

    public function resolve(ResolveIncidentRequest $request, PlatformIncident $incident, ResolveIncident $action): RedirectResponse
    {
        $action->handle($incident, $this->actor($request->user()), $request->validated('note'));

        return back()->with('toast', __('system_health.incident_resolved', ['code' => $incident->code()]));
    }

    private function actor(mixed $user): User
    {
        abort_unless($user instanceof User, 403);

        return $user;
    }
}
