<?php

declare(strict_types=1);

namespace App\Http\Requests\Workspace\Admin\Admins;

use Illuminate\Foundation\Http\FormRequest;

/**
 * Deactivate / reactivate an admin (reason required) and revoke sessions (reason optional).
 */
class AdminReasonRequest extends FormRequest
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
        $optional = $this->routeIs('admin.admins.sessions.destroy');

        return [
            'reason' => [$optional ? 'nullable' : 'required', 'string', 'min:5', 'max:500'],
        ];
    }
}
