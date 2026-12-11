<?php

declare(strict_types=1);

namespace App\Http\Requests\Workspace\Settings;

use App\Actions\Workspace\Settings\NotificationPreferences;
use Illuminate\Foundation\Http\FormRequest;

/**
 * The acting member's own notification preferences (any role).
 */
class UpdateNotificationPreferencesRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->can('access-workspace') ?? false;
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        $events = array_merge(...array_values(NotificationPreferences::GROUPS));

        return [
            'reset' => ['sometimes', 'boolean'],
            'events' => ['sometimes', 'array', function (string $attribute, mixed $value, \Closure $fail) use ($events): void {
                foreach (array_keys((array) $value) as $key) {
                    if (! in_array($key, $events, true)) {
                        $fail(__('workspace.settings.validation.unknown_event', ['event' => (string) $key]));
                    }
                }
            }],
            'events.*' => ['array'],
            'events.*.in_app' => ['sometimes', 'boolean'],
            'events.*.email' => ['sometimes', 'boolean'],
            'events.*.push' => ['sometimes', 'boolean'],
            'events.*.sms' => ['sometimes', 'nullable', 'boolean'],
            'quiet_hours' => ['sometimes', 'array'],
            'quiet_hours.enabled' => ['sometimes', 'boolean'],
            'quiet_hours.from' => ['sometimes', 'date_format:H:i'],
            'quiet_hours.to' => ['sometimes', 'date_format:H:i'],
            'quiet_hours.allow_critical' => ['sometimes', 'boolean'],
        ];
    }
}
