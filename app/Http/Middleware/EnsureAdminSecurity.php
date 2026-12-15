<?php

declare(strict_types=1);

namespace App\Http\Middleware;

use App\Enums\ActorType;
use App\Models\User;
use App\Support\Audit;
use App\Support\Platform\AdminSecurity;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;
use Inertia\Inertia;
use Symfony\Component\HttpFoundation\Response;
use Throwable;

/**
 * Admin console access rules (alias `admin.secure`, applied to the whole /admin group), spec §6.1:
 *
 *  1. Optional IP allowlist (config admin.ip_allowlist / ADMIN_IP_ALLOWLIST): other IPs get the
 *     "IP not allowed" page (403, Figma 33:8058) and the attempt is audited.
 *  2. Mandatory 2FA (config admin.require_2fa): an admin without confirmed 2FA gets the "Set up 2FA" page (403)
 *     and cannot open any admin page; an admin with 2FA who has not passed a 2FA challenge (or a passkey) in this
 *     login is signed out of the session and sent to Fortify's 2FA challenge, then back to the page.
 *  3. Admin session limit (config admin.session_hours, 8 h) from the first /admin page of the session: after that
 *     the session is signed out and the "Session expired" page is shown (Figma 33:8082).
 *
 * Shares `admin_security` (environment badge + session end for the top bar, Figma 33:518) with every admin page.
 */
final class EnsureAdminSecurity
{
    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();

        if (! $user instanceof User || ! $request->hasSession()) {
            return $next($request);
        }

        $session = $request->session();

        if (! AdminSecurity::ipAllowed($request->ip())) {
            return $this->ipBlocked($request, $user);
        }

        $twoFactorPassed = false;

        if (AdminSecurity::requiresTwoFactor()) {
            if (! AdminSecurity::hasTwoFactor($user)) {
                return $this->access($request, 'admin/access/two-factor-required', [
                    'email' => $user->email,
                ], 403);
            }

            if (! AdminSecurity::passedTwoFactor($session, $user)) {
                return $this->challenge($request, $user);
            }

            $twoFactorPassed = true;
        }

        $startedAt = AdminSecurity::startedAt($session, $user) ?? AdminSecurity::start($session, $user);
        $endsAt = $startedAt->addSeconds(AdminSecurity::sessionSeconds());

        if (! $endsAt->isFuture()) {
            return $this->expired($request, $user);
        }

        Inertia::share('admin_security', [
            'environment' => AdminSecurity::environment(),
            'two_factor' => $twoFactorPassed,
            'session_started_at' => $startedAt->toIso8601String(),
            'session_ends_at' => $endsAt->toIso8601String(),
            'session_hours' => (float) config('admin.session_hours', 8),
        ]);

        return $next($request);
    }

    private function ipBlocked(Request $request, User $user): Response
    {
        $requestId = (string) ($request->header('X-Request-Id') ?: 'adm_req_'.Str::lower(Str::random(8)));

        Log::warning('Admin console blocked by IP allowlist', [
            'user_id' => $user->getKey(), 'ip' => $request->ip(), 'path' => $request->path(), 'request_id' => $requestId,
        ]);

        $this->audit('admin.access_ip_blocked', $user, [
            'ip' => $request->ip(), 'path' => '/'.ltrim($request->path(), '/'), 'request_id' => $requestId,
        ]);

        return $this->access($request, 'admin/access/ip-not-allowed', [
            'request_id' => $requestId,
            'time' => now()->toIso8601String(),
        ], 403);
    }

    private function challenge(Request $request, User $user): Response
    {
        $intended = $request->isMethod('GET') && ! $request->header('X-Inertia-Partial-Data')
            ? $request->fullUrl()
            : route('admin.overview');

        Auth::guard('web')->logout();

        $request->session()->regenerateToken();
        $request->session()->put([
            'login.id' => $user->getKey(),
            'login.remember' => false,
            'url.intended' => $intended,
        ]);

        return redirect()->route('two-factor.login');
    }

    private function expired(Request $request, User $user): Response
    {
        $this->audit('admin.session_expired', $user, [
            'hours' => (float) config('admin.session_hours', 8),
        ]);

        Auth::guard('web')->logout();

        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return $this->access($request, 'admin/access/session-expired', [
            'session_hours' => (float) config('admin.session_hours', 8),
        ], 401);
    }

    /**
     * @param  array<string, mixed>  $meta
     */
    private function audit(string $action, User $user, array $meta): void
    {
        try {
            Audit::record($action, $user, $meta, actor: ActorType::PlatformAdmin);
        } catch (Throwable $e) {
            // Never let the audit write turn a denial into a 500.
            report($e);
        }
    }

    /**
     * Stand-alone access page (no admin shell). Rendered in place so it also answers Inertia visits.
     *
     * @param  array<string, mixed>  $props
     */
    private function access(Request $request, string $component, array $props, int $status): Response
    {
        return Inertia::render($component, [
            ...$props,
            'ip' => $request->ip(),
            'environment' => AdminSecurity::environment(),
        ])->toResponse($request)->setStatusCode($status);
    }
}
