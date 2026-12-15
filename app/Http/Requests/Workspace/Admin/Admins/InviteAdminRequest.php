<?php

declare(strict_types=1);

namespace App\Http\Requests\Workspace\Admin\Admins;

use App\Enums\PlatformRole;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/**
 * Invite an admin: work email, role, reason (audited). Super Admin is enforced in the action.
 */
class InviteAdminRequest extends FormRequest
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
            'email' => ['required', 'string', 'email:rfc', 'max:255'],
            'role' => ['required', Rule::enum(PlatformRole::class)],
            'reason' => ['required', 'string', 'min:5', 'max:500'],
        ];
    }
}
