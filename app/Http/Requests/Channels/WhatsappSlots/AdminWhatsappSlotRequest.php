<?php

declare(strict_types=1);

namespace App\Http\Requests\Channels\WhatsappSlots;

use App\Enums\Channels\WaitlistPriority;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/**
 * Admin console WhatsApp slot actions. The rules depend on the route:
 *  reserve        workspace_id (header button) or the {entry} route param, hours, note
 *  release/cancel reason (audited)
 *  move           direction up|down + reason
 *  priority       priority paid|pilot|trial|null + reason
 */
class AdminWhatsappSlotRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->can('platform-admin') ?? false;
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        $reason = ['required', 'string', 'min:5', 'max:500'];

        return match ($this->route()?->getName()) {
            'admin.whatsapp.reserve' => [
                'workspace_id' => ['required', 'uuid', Rule::exists('workspaces', 'id')->whereNull('deleted_at')],
                'hours' => ['nullable', 'integer', Rule::in([24, 48, 72])],
                'note' => ['nullable', 'string', 'max:500'],
            ],
            'admin.whatsapp.entries.reserve' => [
                'hours' => ['nullable', 'integer', Rule::in([24, 48, 72])],
                'note' => ['nullable', 'string', 'max:500'],
            ],
            'admin.whatsapp.entries.move' => [
                'direction' => ['required', Rule::in(['up', 'down'])],
                'reason' => $reason,
            ],
            'admin.whatsapp.entries.priority' => [
                'priority' => ['present', 'nullable', Rule::enum(WaitlistPriority::class)],
                'reason' => $reason,
            ],
            'admin.whatsapp.entries.release', 'admin.whatsapp.entries.cancel' => ['reason' => $reason],
            default => [],
        };
    }
}
