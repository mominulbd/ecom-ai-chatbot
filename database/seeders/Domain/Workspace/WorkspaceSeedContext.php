<?php

declare(strict_types=1);

namespace Database\Seeders\Domain\Workspace;

use App\Models\User;
use App\Models\Workspace;
use App\Support\Tenancy\CurrentWorkspace;
use Closure;
use Database\Seeders\DatabaseSeeder;

/**
 * Shared helpers for the workspace sub-seeders: the demo workspace and its users, and a guaranteed
 * demo-workspace context when a seeder runs on its own.
 */
final class WorkspaceSeedContext
{
    public static function run(Closure $callback): void
    {
        if (CurrentWorkspace::check()) {
            $callback();

            return;
        }

        CurrentWorkspace::runAs(self::demo(), fn () => $callback());
    }

    public static function demo(): Workspace
    {
        return Workspace::query()->where('slug', DatabaseSeeder::DEMO_SLUG)->firstOrFail();
    }

    public static function owner(): User
    {
        return User::query()->where('email', 'owner@demo.test')->firstOrFail();
    }

    public static function agent(): ?User
    {
        return User::query()->where('email', 'agent@demo.test')->first();
    }

    public static function admin(): ?User
    {
        return User::query()->where('email', 'admin@ecomaichat.test')->first();
    }
}
