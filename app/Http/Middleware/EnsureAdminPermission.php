<?php

declare(strict_types=1);

namespace App\Http\Middleware;

use App\Enums\PlatformRole;
use App\Exceptions\ApiExceptionRenderer;
use App\Exceptions\DomainException;
use App\Http\Controllers\Web\Workspace\Admin\AccessDeniedController;
use App\Support\Platform\AdminAccess;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Routing\Route;
use Inertia\Inertia;
use Symfony\Component\HttpFoundation\Response;

/**
 * Admin console permission check (alias `admin.permission`, applied to the whole /admin group).
 * Maps the route name to a module (config/admin_permissions.php `routes`) and the HTTP method to a
 * level (GET/HEAD = view, others = edit), then checks the admin's role in the matrix.
 *
 * Denied: browser/Inertia GET → the "permission denied" admin page (403, Figma 33:50023 pattern);
 * Inertia mutation → back with an error toast; JSON → `{code: ADMIN_PERMISSION_DENIED}` 403;
 * any other request → plain 403.
 */
final class EnsureAdminPermission
{
    public function handle(Request $request, Closure $next): Response
    {
        $route = $request->route();

        if (! $route instanceof Route) {
            return $next($request);
        }

        $name = (string) $route->getName();

        // Every admin page (also those not rendered through AdminController, e.g. billing) gets the
        // admin's role + module levels for the sidebar filter and action gating (use-admin-access.ts).
        Inertia::share('admin_access', fn (): array => AdminAccess::forFrontend(AdminAccess::user()));

        if (in_array($name, (array) config('admin_permissions.always_allowed', []), true)) {
            return $next($request);
        }

        $module = AdminAccess::moduleForRoute($route);
        $user = $request->user();

        if ($module === null) {
            // Unmapped admin route: Super Admin only (fail closed).
            $allowed = AdminAccess::role($user) === PlatformRole::SuperAdmin;
            $level = AdminAccess::APPROVE;
        } else {
            $level = AdminAccess::requiredLevel($request, $module);
            $allowed = AdminAccess::can($user, $module, $level);
        }

        if ($allowed) {
            return $next($request);
        }

        return $this->deny($request, $module, $level);
    }

    private function deny(Request $request, ?string $module, string $level): Response
    {
        $message = __('admin_access.denied_toast', [
            'module' => $module === null ? __('admin_access.this_page') : AdminAccess::moduleLabel($module),
        ]);

        if (ApiExceptionRenderer::wantsJson($request)) {
            throw DomainException::make('ADMIN_PERMISSION_DENIED', $message, 403);
        }

        if (in_array($request->method(), ['GET', 'HEAD'], true)) {
            return app(AccessDeniedController::class)->show($request, $module, $level)
                ->toResponse($request)
                ->setStatusCode(403);
        }

        if ($request->header('X-Inertia')) {
            return back()->with('toast', ['type' => 'error', 'message' => $message, 'code' => 'ADMIN_PERMISSION_DENIED']);
        }

        abort(403, $message);
    }
}
