<?php

declare(strict_types=1);

namespace App\Http\Requests\Workspace\Admin\Admins;

use App\Enums\PlatformRole;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/**
 * Change an admin's role: the new role and a reason (audited).
 */
class ChangeAdminRoleRequest extends FormRequest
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
            'role' => ['required', Rule::enum(PlatformRole::class)],
            'reason' => ['required', 'string', 'min:5', 'max:500'],
        ];
    }
}
