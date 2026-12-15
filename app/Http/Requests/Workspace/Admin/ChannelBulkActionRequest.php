<?php

declare(strict_types=1);

namespace App\Http\Requests\Workspace\Admin;

use App\Actions\Workspace\Admin\Channels\BulkChannelAction;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/**
 * Admin console · bulk re-check / resubscribe / notify on selected channels (max 100).
 * Resubscribe and notify need an audited reason.
 */
class ChannelBulkActionRequest extends FormRequest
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
        return [
            'action' => ['required', 'string', Rule::in(BulkChannelAction::ACTIONS)],
            'ids' => ['required', 'array', 'min:1', 'max:'.BulkChannelAction::MAX],
            'ids.*' => ['required', 'uuid'],
            'reason' => ['nullable', 'required_unless:action,recheck', 'string', 'min:5', 'max:500'],
        ];
    }
}
