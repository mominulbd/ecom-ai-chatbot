<?php

declare(strict_types=1);

namespace App\Actions\Workspace\Settings;

use App\Models\Membership;

/**
 * Save the acting member's notification preferences (only for themselves, in the current workspace).
 */
final class UpdateNotificationPreferences
{
    /**
     * @param  array<string, mixed>  $data  {events?: {event: {in_app?, email?, push?, sms?}}, quiet_hours?: {...}}
     * @return array{events: array<string, array{in_app: bool, email: bool, push: bool, sms: bool|null}>, quiet_hours: array{enabled: bool, from: string, to: string, allow_critical: bool}}
     */
    public function handle(Membership $membership, array $data): array
    {
        $prefs = ($data['reset'] ?? false) === true
            ? NotificationPreferences::defaults()
            : NotificationPreferences::merge(NotificationPreferences::for($membership), $data);

        $membership->forceFill(['notification_preferences' => $prefs])->save();

        return $prefs;
    }
}
