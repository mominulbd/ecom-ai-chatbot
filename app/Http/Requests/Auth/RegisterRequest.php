<?php

declare(strict_types=1);

namespace App\Http\Requests\Auth;

use App\Concerns\PasswordValidationRules;
use App\Concerns\ProfileValidationRules;
use App\Enums\Locale;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/**
 * Same rules as the web registration (Fortify CreateNewUser).
 */
class RegisterRequest extends FormRequest
{
    use PasswordValidationRules, ProfileValidationRules;

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            ...$this->profileRules(),
            'password' => $this->passwordRules(),
            'locale' => ['nullable', Rule::enum(Locale::class)],
            'device_name' => ['nullable', 'string', 'max:120'],
            /** Invitation token from an invite link; accepted by the workspace feature. */
            'invite_token' => ['nullable', 'string', 'max:128'],
        ];
    }
}
