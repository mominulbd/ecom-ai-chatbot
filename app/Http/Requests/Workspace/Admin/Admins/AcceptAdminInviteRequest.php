<?php

declare(strict_types=1);

namespace App\Http\Requests\Workspace\Admin\Admins;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rules\Password;

/**
 * Accept an admin invite. Guests create their account here (name + password, min 12 characters);
 * a signed-in user only confirms.
 */
class AcceptAdminInviteRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        if ($this->user() !== null) {
            return [];
        }

        return [
            'name' => ['required', 'string', 'max:255'],
            'password' => ['required', 'string', 'confirmed', Password::min(12)],
        ];
    }
}
