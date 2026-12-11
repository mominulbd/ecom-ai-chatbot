<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Workspace;

use App\Actions\Workspace\Settings\DeleteWorkspace;
use App\Actions\Workspace\Settings\GetUsageSummary;
use App\Actions\Workspace\Settings\NotificationPreferences;
use App\Actions\Workspace\Settings\UpdateNotificationPreferences;
use App\Actions\Workspace\Settings\UpdateWorkspaceSettings;
use App\Http\Controllers\Controller;
use App\Http\Requests\Workspace\Settings\DeleteWorkspaceRequest;
use App\Http\Requests\Workspace\Settings\UpdateNotificationPreferencesRequest;
use App\Http\Requests\Workspace\Settings\UpdateWorkspaceSettingsRequest;
use App\Http\Resources\Core\WorkspaceResource;
use App\Http\Resources\Workspace\UsageSummaryResource;
use App\Http\Resources\Workspace\WorkspaceSettingsNotificationsResource;
use App\Http\Resources\Workspace\WorkspaceSettingsResource;
use App\Models\Membership;
use App\Models\User;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Workspace settings for the mobile app: profile, language & region, the member's notification preferences,
 * AI usage, and deleting the workspace. Select the workspace with `X-Workspace-Id`.
 *
 * @tags Workspace settings
 */
class SettingsController extends Controller
{
    /**
     * Get workspace settings.
     *
     * Business profile (name, logo, business type, phone, `profile.*` details) and `region` preferences.
     */
    public function show(): WorkspaceSettingsResource
    {
        return WorkspaceSettingsResource::make(CurrentWorkspace::get());
    }

    /**
     * Update workspace settings.
     *
     * Partial update: send only the fields to change. Owner/admin only (403 for agents). To upload a logo send
     * `multipart/form-data` with `logo` (PNG/JPG/WebP, max 2 MB) via `POST` + `_method=PATCH`; `remove_logo=true` removes it.
     * Phones are normalised to E.164 (`+8801XXXXXXXXX`).
     */
    public function update(UpdateWorkspaceSettingsRequest $request, UpdateWorkspaceSettings $update): WorkspaceSettingsResource
    {
        return WorkspaceSettingsResource::make($update->handle(CurrentWorkspace::get(), $request->user(), $request->validated()));
    }

    /**
     * Get my notification preferences.
     *
     * Event × channel matrix (`in_app`, `email`, `push`, `sms` — `null` when SMS is not offered for that event)
     * and quiet hours, for the signed-in member in the current workspace.
     */
    public function notifications(Request $request): WorkspaceSettingsNotificationsResource
    {
        return WorkspaceSettingsNotificationsResource::make(NotificationPreferences::for($this->membership($request)));
    }

    /**
     * Update my notification preferences.
     *
     * Partial: `{"events": {"new_order": {"email": true}}, "quiet_hours": {"enabled": false}}`, or `{"reset": true}`
     * for the defaults. Critical events (`ai_exhausted`, `channel_reauth`) always stay on in-app.
     */
    public function updateNotifications(UpdateNotificationPreferencesRequest $request, UpdateNotificationPreferences $update): WorkspaceSettingsNotificationsResource
    {
        return WorkspaceSettingsNotificationsResource::make($update->handle($this->membership($request), $request->validated()));
    }

    /**
     * AI usage.
     *
     * AI replies, tokens and cost (micro-USD) per provider and purpose, plus a daily series.
     * `period`: `7d`, `30d` (default) or `90d`.
     */
    public function usage(Request $request, GetUsageSummary $summary): UsageSummaryResource
    {
        $period = (string) $request->query('period', '30d');

        return UsageSummaryResource::make($summary->handle(CurrentWorkspace::get(), array_key_exists($period, GetUsageSummary::PERIODS) ? $period : '30d'));
    }

    /**
     * Delete the workspace.
     *
     * Owner only. `confirm_name` must equal the workspace name. Soft-deletes the workspace, disconnects its channels
     * and cancels pending invitations. Returns the workspace the user is switched to (`data: null` = none left).
     */
    public function destroy(DeleteWorkspaceRequest $request, DeleteWorkspace $delete): JsonResponse
    {
        $next = $delete->handle(CurrentWorkspace::get(), $request->user(), (string) $request->validated('confirm_name'));

        return response()->json(['data' => $next === null ? null : WorkspaceResource::make($next)->resolve($request)]);
    }

    private function membership(Request $request): Membership
    {
        /** @var User $user */
        $user = $request->user();

        return $user->membershipIn(CurrentWorkspace::get()) ?? abort(403);
    }
}
