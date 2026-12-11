<?php

declare(strict_types=1);

namespace App\Http\Controllers\Web\Workspace;

use App\Actions\Workspace\Settings\DeleteWorkspace;
use App\Actions\Workspace\Settings\GetSettingsOverview;
use App\Actions\Workspace\Settings\GetUsageSummary;
use App\Actions\Workspace\Settings\NotificationPreferences;
use App\Actions\Workspace\Settings\UpdateNotificationPreferences;
use App\Actions\Workspace\Settings\UpdateWorkspaceSettings;
use App\Actions\Workspace\Settings\WorkspacePreferences;
use App\Http\Controllers\Controller;
use App\Http\Requests\Workspace\Settings\DeleteWorkspaceRequest;
use App\Http\Requests\Workspace\Settings\UpdateNotificationPreferencesRequest;
use App\Http\Requests\Workspace\Settings\UpdateWorkspaceSettingsRequest;
use App\Http\Resources\Workspace\UsageSummaryResource;
use App\Http\Resources\Workspace\WorkspaceSettingsNotificationsResource;
use App\Http\Resources\Workspace\WorkspaceSettingsResource;
use App\Models\Membership;
use App\Models\User;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Route;
use Inertia\Inertia;
use Inertia\Response;

/**
 * Workspace settings (Figma 15 Settings): home, business profile, workspace, language & region,
 * notifications, usage, data & privacy (delete workspace).
 */
class SettingsController extends Controller
{
    public function index(Request $request, GetSettingsOverview $overview): Response
    {
        $workspace = CurrentWorkspace::get();

        return Inertia::render('workspace/settings/index', [
            'settings' => WorkspaceSettingsResource::make($workspace)->resolve(),
            'overview' => $overview->handle($workspace),
            'notifications' => $this->notificationSummary($request),
            'can' => $this->abilities($request),
        ]);
    }

    public function business(Request $request): Response
    {
        return Inertia::render('workspace/settings/business', [
            'settings' => WorkspaceSettingsResource::make(CurrentWorkspace::get())->resolve(),
            'options' => ['business_types' => WorkspacePreferences::BUSINESS_TYPES],
            'can' => $this->abilities($request),
        ]);
    }

    public function workspace(Request $request): Response
    {
        return Inertia::render('workspace/settings/workspace', [
            'settings' => WorkspaceSettingsResource::make(CurrentWorkspace::get())->resolve(),
            'options' => ['timezones' => WorkspacePreferences::TIMEZONES],
            'app_url' => preg_replace('~^https?://~', '', rtrim((string) config('app.url'), '/')),
            'can' => $this->abilities($request),
        ]);
    }

    public function region(Request $request): Response
    {
        return Inertia::render('workspace/settings/region', [
            'settings' => WorkspaceSettingsResource::make(CurrentWorkspace::get())->resolve(),
            'options' => [
                'timezones' => WorkspacePreferences::TIMEZONES,
                'date_formats' => WorkspacePreferences::DATE_FORMATS,
                'week_starts' => WorkspacePreferences::WEEK_STARTS,
                'weekends' => WorkspacePreferences::WEEKENDS,
            ],
            'can' => $this->abilities($request),
        ]);
    }

    public function update(UpdateWorkspaceSettingsRequest $request, UpdateWorkspaceSettings $update): RedirectResponse
    {
        $update->handle(CurrentWorkspace::get(), $request->user(), $request->validated());

        return back()->with('toast', __('workspace.settings.saved'));
    }

    public function notifications(Request $request): Response
    {
        $membership = $this->membership($request);

        return Inertia::render('workspace/settings/notifications', [
            'preferences' => WorkspaceSettingsNotificationsResource::make(NotificationPreferences::for($membership))->resolve(),
            'contact' => [
                'email' => $request->user()->email,
                'email_verified' => $request->user()->email_verified_at !== null,
                'devices' => $request->user()->devices()->count(),
                'phone' => CurrentWorkspace::get()->phone,
            ],
        ]);
    }

    public function updateNotifications(UpdateNotificationPreferencesRequest $request, UpdateNotificationPreferences $update): RedirectResponse
    {
        $update->handle($this->membership($request), $request->validated());

        return back()->with('toast', __('workspace.settings.notifications.saved'));
    }

    public function usage(Request $request, GetUsageSummary $summary): Response
    {
        $period = (string) $request->query('period', '30d');
        $period = array_key_exists($period, GetUsageSummary::PERIODS) ? $period : '30d';

        return Inertia::render('workspace/settings/usage', [
            'usage' => UsageSummaryResource::make($summary->handle(CurrentWorkspace::get(), $period))->resolve(),
            'period' => $period,
            'billing_url' => $this->billingUrl(),
        ]);
    }

    public function dataPrivacy(Request $request): Response
    {
        $workspace = CurrentWorkspace::get();

        return Inertia::render('workspace/settings/data-privacy', [
            'settings' => WorkspaceSettingsResource::make($workspace)->resolve(),
            'stats' => [
                'members' => $workspace->memberships()->count(),
                'channels' => $workspace->channels()->count(),
            ],
            'can' => $this->abilities($request),
        ]);
    }

    public function destroy(DeleteWorkspaceRequest $request, DeleteWorkspace $delete): RedirectResponse
    {
        $next = $delete->handle(CurrentWorkspace::get(), $request->user(), (string) $request->validated('confirm_name'));

        return redirect()->route($next !== null ? 'dashboard' : 'onboarding')
            ->with('toast', __('workspace.settings.delete.deleted'));
    }

    /**
     * @return array{manage: bool, delete: bool}
     */
    private function abilities(Request $request): array
    {
        return [
            'manage' => Gate::forUser($request->user())->allows('manage-workspace'),
            'delete' => Gate::forUser($request->user())->allows('owner-workspace'),
        ];
    }

    /**
     * @return array{enabled_events: int, total_events: int, channels: int}
     */
    private function notificationSummary(Request $request): array
    {
        $prefs = NotificationPreferences::for($this->membership($request));
        $enabled = count(array_filter($prefs['events'], fn (array $c): bool => in_array(true, $c, true)));

        return ['enabled_events' => $enabled, 'total_events' => count($prefs['events']), 'channels' => count(NotificationPreferences::CHANNELS)];
    }

    private function membership(Request $request): Membership
    {
        /** @var User $user */
        $user = $request->user();

        return $user->membershipIn(CurrentWorkspace::get()) ?? abort(403);
    }

    private function billingUrl(): ?string
    {
        try {
            return Route::has('billing.index') ? route('billing.index') : null;
        } catch (\Throwable) {
            return null;
        }
    }
}
