<?php

declare(strict_types=1);

namespace App\Actions\Fortify;

use App\Concerns\PasswordValidationRules;
use App\Concerns\ProfileValidationRules;
use App\Enums\Locale;
use App\Models\User;
use App\Support\Tenancy\PendingInvitation;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\Rule;
use Laravel\Fortify\Contracts\CreatesNewUsers;

/**
 * Shared by Fortify (web) and the mobile API register endpoint.
 */
class CreateNewUser implements CreatesNewUsers
{
    use PasswordValidationRules, ProfileValidationRules;

    /**
     * Validate and create a newly registered user.
     *
     * @param  array<string, mixed>  $input
     */
    public function create(array $input): User
    {
        Validator::make($input, [
            ...$this->profileRules(),
            'password' => $this->passwordRules(),
            'locale' => ['nullable', Rule::enum(Locale::class)],
            'invite_token' => ['nullable', 'string', 'max:128'],
        ])->validate();

        // The workspace feature accepts the invitation after sign-up.
        PendingInvitation::put($input['invite_token'] ?? null);

        return User::create([
            'name' => $input['name'],
            'email' => $input['email'],
            'password' => $input['password'],
            'locale' => $input['locale'] ?? app()->getLocale(),
        ]);
    }
}
