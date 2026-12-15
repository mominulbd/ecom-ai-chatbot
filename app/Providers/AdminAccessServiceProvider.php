<?php

declare(strict_types=1);

namespace App\Providers;

use App\Models\User;
use App\Support\Platform\AdminAccess;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\ServiceProvider;

/**
 * Gate abilities for the admin console permission matrix (config/admin_permissions.php):
 *
 *     Gate::authorize('admin', ['flags', 'edit']);       // module + level (view | edit | approve)
 *     Gate::allows('admin-approve', 'impersonation');    // approve-level actions (write mode, two-person)
 */
final class AdminAccessServiceProvider extends ServiceProvider
{
    public function boot(): void
    {
        Gate::define('admin', fn (User $user, string $module, string $level = AdminAccess::VIEW): bool => AdminAccess::can($user, $module, $level));
        Gate::define('admin-approve', fn (User $user, string $module): bool => AdminAccess::canApprove($user, $module));
    }
}
