<?php

declare(strict_types=1);

namespace App\Http\Requests\Workspace;

use App\Enums\MemberRole;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/**
 * Invite teammates. `emails` is a list, or one comma/space separated string ("a@x.com, b@y.com").
 */
class InviteMembersRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->can('manage-team') ?? false;
    }

    protected function prepareForValidation(): void
    {
        $emails = $this->input('emails', $this->input('email'));

        if (is_string($emails)) {
            $emails = preg_split('/[\s,;]+/', $emails, -1, PREG_SPLIT_NO_EMPTY) ?: [];
        }

        $this->merge(['emails' => is_array($emails) ? array_values(array_map(fn ($e) => strtolower(trim((string) $e)), $emails)) : $emails]);
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            /** One or more email addresses (max 10 per request). */
            'emails' => ['required', 'array', 'min:1', 'max:10'],
            'emails.*' => ['required', 'email:rfc', 'max:255', 'distinct'],
            /** `admin` or `agent`. */
            'role' => ['required', Rule::in([MemberRole::Admin->value, MemberRole::Agent->value])],
        ];
    }

    /**
     * @return list<string>
     */
    public function emails(): array
    {
        return $this->validated('emails');
    }

    public function role(): MemberRole
    {
        return MemberRole::from($this->validated('role'));
    }
}
