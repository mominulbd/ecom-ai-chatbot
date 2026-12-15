<?php

declare(strict_types=1);

namespace Database\Factories;

use App\Enums\MemberRole;
use App\Models\User;
use App\Models\Workspace;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Laravel\Fortify\Contracts\TwoFactorAuthenticationProvider;

/**
 * @extends Factory<User>
 */
class UserFactory extends Factory
{
    /**
     * The current password being used by the factory.
     */
    protected static ?string $password;

    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'name' => fake()->name(),
            'email' => fake()->unique()->safeEmail(),
            'email_verified_at' => now(),
            'password' => static::$password ??= Hash::make('password'),
            'remember_token' => Str::random(10),
            'locale' => 'bn',
            'is_platform_admin' => false,
            // Platform admins must have 2FA (EnsureAdminSecurity), so an admin gets confirmed 2FA by default,
            // including `create(['is_platform_admin' => true])`. Pass these as null to build an admin without 2FA.
            'two_factor_secret' => fn (array $attributes) => (bool) ($attributes['is_platform_admin'] ?? false)
                ? encrypt(app(TwoFactorAuthenticationProvider::class)->generateSecretKey())
                : null,
            'two_factor_recovery_codes' => fn (array $attributes) => (bool) ($attributes['is_platform_admin'] ?? false)
                ? encrypt((string) json_encode(['recovery-code-1', 'recovery-code-2']))
                : null,
            'two_factor_confirmed_at' => fn (array $attributes) => (bool) ($attributes['is_platform_admin'] ?? false) ? now() : null,
        ];
    }

    /**
     * Indicate that the model's email address should be unverified.
     */
    public function unverified(): static
    {
        return $this->state(fn (array $attributes) => [
            'email_verified_at' => null,
        ]);
    }

    /**
     * Indicate that the model has two-factor authentication configured.
     */
    public function withTwoFactor(): static
    {
        return $this->state(fn (array $attributes) => [
            'two_factor_secret' => encrypt('secret'),
            'two_factor_recovery_codes' => encrypt(json_encode(['recovery-code-1'])),
            'two_factor_confirmed_at' => now(),
        ]);
    }

    /**
     * A platform (operator) admin, with confirmed 2FA (see definition()).
     */
    public function platformAdmin(): static
    {
        return $this->state(fn (array $attributes) => ['is_platform_admin' => true]);
    }

    /**
     * Remove two-factor authentication (e.g. a platform admin who has not set up 2FA yet).
     */
    public function withoutTwoFactor(): static
    {
        return $this->state(fn (array $attributes) => [
            'two_factor_secret' => null,
            'two_factor_recovery_codes' => null,
            'two_factor_confirmed_at' => null,
        ]);
    }

    /**
     * Attach the user to a workspace (a new one by default) and make it current.
     */
    public function withWorkspace(?Workspace $workspace = null, MemberRole $role = MemberRole::Owner): static
    {
        return $this->afterCreating(function (User $user) use ($workspace, $role): void {
            $ws = $workspace ?? Workspace::factory()->create(['owner_id' => $role === MemberRole::Owner ? $user->id : null]);
            $ws->addMember($user, $role);
            $user->forceFill(['current_workspace_id' => $ws->id])->save();
        });
    }
}
