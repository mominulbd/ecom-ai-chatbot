<?php

declare(strict_types=1);

namespace App\Http\Controllers\Web\Workspace\Admin;

use App\Enums\PlatformRole;
use App\Models\User;
use App\Support\Platform\AdminAccess;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;
use Inertia\Response;

/**
 * "Permission denied" admin page (Figma 19, Overview / Permission denied 33:50023 pattern), rendered with
 * status 403 by App\Http\Middleware\EnsureAdminPermission when the admin's role lacks the module level.
 * Not routed on its own.
 */
class AccessDeniedController extends AdminController
{
    /** Landing route per module (first one that exists wins). */
    private const array MODULE_ROUTES = [
        'overview' => ['admin.overview'],
        'tenants' => ['admin.tenants.index'],
        'impersonation' => ['admin.impersonation.index'],
        'plans' => ['admin.billing.plans.index', 'admin.billing.index'],
        'subscriptions' => ['admin.billing.subscriptions.index', 'admin.billing.index'],
        'payments' => ['admin.billing.payments.index', 'admin.billing.index'],
        'usage' => ['admin.ai-cost.index'],
        'credits' => ['admin.billing.credits.index', 'admin.credits.index'],
        'channels' => ['admin.channels.index'],
        'webhooks' => ['admin.webhooks.index'],
        'delivery' => ['admin.delivery.index'],
        'ai_review' => ['admin.evals.index', 'admin.ai-quality.index'],
        'flags' => ['admin.flags.index'],
        'announcements' => ['admin.announcements.index'],
        'tickets' => ['admin.tickets.index'],
        'tutorials' => ['admin.tutorials.index'],
        'system' => ['admin.system.index'],
        'compliance' => ['admin.compliance.index'],
        'audit' => ['admin.audit.index'],
        'admins' => ['admin.admins.index'],
        'settings' => ['admin.settings.index'],
    ];

    public function show(Request $request, ?string $module, string $level): Response
    {
        /** @var User|null $user */
        $user = $request->user();
        $role = AdminAccess::role($user);

        $accessible = [];
        foreach (AdminAccess::modules() as $key => $label) {
            $has = AdminAccess::level($user, $key);
            if ($has !== AdminAccess::NONE && $key !== $module) {
                $accessible[] = ['module' => $key, 'label' => $label, 'level' => $has, 'href' => $this->href($key)];
            }
        }

        $allowedRoles = $module === null
            ? [PlatformRole::SuperAdmin]
            : AdminAccess::rolesWith($module, $level);

        return $this->render('admin/forbidden', [
            'module' => $module,
            'module_label' => $module === null ? null : AdminAccess::moduleLabel($module),
            'level' => $level,
            'current_level' => $module === null ? AdminAccess::NONE : AdminAccess::level($user, $module),
            'role' => $role?->value,
            'role_label' => $role === null ? null : AdminAccess::roleLabel($role),
            'allowed_roles' => array_map(fn (PlatformRole $r): string => AdminAccess::roleLabel($r), $allowedRoles),
            'accessible' => $accessible,
        ]);
    }

    private function href(string $module): ?string
    {
        foreach (self::MODULE_ROUTES[$module] ?? [] as $name) {
            if (Route::has($name)) {
                return route($name);
            }
        }

        /** @var array<string, string> $comingSoon */
        $comingSoon = config('admin_permissions.coming_soon', []);
        $slug = array_search($module, $comingSoon, true);

        return is_string($slug) && Route::has('admin.coming-soon') && array_key_exists($slug, ComingSoonController::MODULES)
            ? route('admin.coming-soon', ['module' => $slug])
            : null;
    }
}
