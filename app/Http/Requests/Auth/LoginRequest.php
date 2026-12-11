<?php

declare(strict_types=1);

namespace App\Http\Requests\Auth;

use Illuminate\Foundation\Http\FormRequest;

class LoginRequest extends FormRequest
{
    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'email' => ['required', 'string', 'email', 'max:255'],
            'password' => ['required', 'string', 'max:255'],
            /** Shown in the user's token list, e.g. "iPhone 16 (iOS 26)". */
            'device_name' => ['nullable', 'string', 'max:120'],
        ];
    }
}
