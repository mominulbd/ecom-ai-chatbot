<?php

declare(strict_types=1);

namespace App\Console\Commands;

use App\Enums\PlatformRole;
use App\Models\PlatformAdmin;
use App\Models\User;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Validator;

final class CreatePlatformAdmin extends Command
{
    protected $signature = 'app:create-admin {email} {--name=Platform Admin}';

    protected $description = 'Create (or promote) a platform super-admin user';

    public function handle(): int
    {
        $email = (string) $this->argument('email');

        if (Validator::make(['email' => $email], ['email' => 'required|email'])->fails()) {
            $this->error('Invalid email address.');

            return self::FAILURE;
        }

        $user = User::query()->where('email', $email)->first();

        if ($user === null) {
            $password = (string) $this->secret('Password (min 12 characters)');

            if (mb_strlen($password) < 12) {
                $this->error('Password must be at least 12 characters.');

                return self::FAILURE;
            }

            $user = new User;
            $user->forceFill([
                'name' => (string) $this->option('name'),
                'email' => $email,
                'password' => Hash::make($password),
                'email_verified_at' => now(),
            ]);
        }

        $user->forceFill(['is_platform_admin' => true])->save();
        PlatformAdmin::query()->updateOrCreate(['user_id' => $user->id], ['role' => PlatformRole::SuperAdmin]);

        $this->info("Platform admin ready: {$email}");

        if (config('admin.require_2fa', true) && ! $user->hasEnabledTwoFactorAuthentication()) {
            $this->warn('Two-factor authentication is mandatory for the admin console.');
            $this->line('At first sign-in the admin is asked to set up 2FA (Settings → Security, authenticator app)');
            $this->line('before any /admin page opens. Admin sessions last '.config('admin.session_hours', 8).' hours.');
        }

        return self::SUCCESS;
    }
}
