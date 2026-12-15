<?php

declare(strict_types=1);

namespace Database\Seeders;

use App\Enums\MemberRole;
use App\Enums\PlatformRole;
use App\Enums\WorkspaceStatus;
use App\Models\PlatformAdmin;
use App\Models\User;
use App\Models\Workspace;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Database\Seeder;

/**
 * Core seed data, then every `Database\Seeders\Domain\*Seeder` (alphabetical), each run inside the
 * demo workspace context (CurrentWorkspace::runAs), so tenant models auto-fill `workspace_id`.
 *
 * Logins (password "password"): owner@demo.test, agent@demo.test, admin@ecomaichat.test (platform admin).
 */
class DatabaseSeeder extends Seeder
{
    public const string DEMO_SLUG = 'demo-fashion-bd';

    public function run(): void
    {
        $admin = $this->user('admin@ecomaichat.test', 'Platform Admin', 'en', platformAdmin: true);
        PlatformAdmin::query()->updateOrCreate(['user_id' => $admin->id], ['role' => PlatformRole::SuperAdmin]);

        $owner = $this->user('owner@demo.test', 'Rahim Uddin', 'bn');
        $agent = $this->user('agent@demo.test', 'Karim Ahmed', 'bn');

        $workspace = Workspace::query()->updateOrCreate(['slug' => self::DEMO_SLUG], [
            'name' => 'Demo Fashion BD',
            'business_type' => 'fashion',
            'phone' => '+8801711000000',
            'timezone' => 'Asia/Dhaka',
            'default_locale' => 'bn',
            'status' => WorkspaceStatus::Active,
            'owner_id' => $owner->id,
            'onboarded_at' => now(),
        ]);

        $workspace->addMember($owner, MemberRole::Owner);
        $workspace->addMember($agent, MemberRole::Agent);

        foreach ([$owner, $agent] as $user) {
            $user->forceFill(['current_workspace_id' => $workspace->id])->save();
        }

        $this->runDomainSeeders($workspace);

        // Platform data (no tenant scope): the admin console's starter golden eval set.
        $this->call(EvalSetSeeder::class);
    }

    private function user(string $email, string $name, string $locale, bool $platformAdmin = false): User
    {
        $user = User::query()->firstOrNew(['email' => $email]);
        $user->fill(['name' => $name, 'password' => 'password', 'locale' => $locale]);
        $user->forceFill(['email_verified_at' => $user->email_verified_at ?? now(), 'is_platform_admin' => $platformAdmin])->save();

        return $user;
    }

    private function runDomainSeeders(Workspace $workspace): void
    {
        $files = glob(__DIR__.'/Domain/*Seeder.php') ?: [];
        sort($files);

        foreach ($files as $file) {
            $class = __NAMESPACE__.'\\Domain\\'.basename($file, '.php');

            if (class_exists($class)) {
                CurrentWorkspace::runAs($workspace, fn () => $this->call($class));
            }
        }
    }
}
