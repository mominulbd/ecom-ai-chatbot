<?php

declare(strict_types=1);

namespace App\Http\Resources\Workspace;

use App\Actions\Workspace\Settings\NotificationPreferences;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * The acting member's notification preferences: `events` (event => {in_app, email, push, sms|null}), `quiet_hours`,
 * plus the event `groups`, `critical` events (always in-app) and `sms_events` for rendering the matrix.
 *
 * @property array{events: array<string, array<string, bool|null>>, quiet_hours: array<string, mixed>} $resource
 */
class WorkspaceSettingsNotificationsResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'events' => $this->resource['events'],
            'quiet_hours' => $this->resource['quiet_hours'],
            'groups' => NotificationPreferences::GROUPS,
            'critical' => NotificationPreferences::CRITICAL,
            'sms_events' => NotificationPreferences::SMS_EVENTS,
        ];
    }
}
