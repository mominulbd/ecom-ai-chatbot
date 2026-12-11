<?php

declare(strict_types=1);

namespace App\Http\Requests\Workspace;

use App\Enums\MemberRole;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateMemberRoleRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->can('manage-team') ?? false;
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            /** `admin` or `agent` (ownership moves only through transfer). */
            'role' => ['required', Rule::in([MemberRole::Admin->value, MemberRole::Agent->value])],
        ];
    }

    public function role(): MemberRole
    {
        return MemberRole::from($this->validated('role'));
    }
}
