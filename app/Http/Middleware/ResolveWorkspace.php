<?php

declare(strict_types=1);

namespace App\Http\Middleware;

use App\Enums\MemberRole;
use App\Exceptions\DomainException;
use App\Models\Membership;
use App\Models\User;
use App\Services\Workspace\Impersonation;
use App\Support\Tenancy\CurrentWorkspace;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Symfony\Component\HttpFoundation\Response;

/**
 * Resolves the current workspace (alias `workspace`). Runs after auth and before route model binding.
 *
 * - API (`api/*`): `X-Workspace-Id` header, else the user's current workspace.
 * - Web: `users.current_workspace_id` (switch with POST /workspaces/{workspace}/switch).
 * - Not a member of the requested workspace: 403 WORKSPACE_FORBIDDEN.
 * - No workspace at all: API 409 NO_WORKSPACE, web redirect to `onboarding`.
 * - Suspended workspace: 403 WORKSPACE_SUSPENDED (platform admins pass).
 */
final class ResolveWorkspace
{
    public const string HEADER = 'X-Workspace-Id';

    public function handle(Request $request, Closure $next): Response
    {
        /** @var User|null $user */
        $user = $request->user();

        if ($user === null) {
            return $next($request);
        }

        $isApi = $request->is('api/*');
        $requested = $isApi ? $request->header(self::HEADER) : null;

        // Support impersonation (workspace feature, admin console): a platform admin with an active session
        // acts in the impersonated workspace as an admin; read-only sessions reject mutations.
        if (! $isApi && ($impersonation = Impersonation::active($request)) !== null) {
            Impersonation::guard($request, $impersonation);
            CurrentWorkspace::set($impersonation->workspace_id, MemberRole::Admin);

            return $next($request);
        }

        $memberships = $user->memberships()->with('workspace')->get();
        $user->setRelation('memberships', $memberships);

        if (filled($requested)) {
            /** @var Membership|null $membership */
            $membership = Str::isUuid($requested) ? $memberships->firstWhere('workspace_id', $requested) : null;

            if ($membership === null || $membership->workspace === null) {
                throw DomainException::make('WORKSPACE_FORBIDDEN', __('You are not a member of this workspace.'), 403);
            }
        } else {
            /** @var Membership|null $membership */
            $membership = $memberships->first(fn (Membership $m): bool => $m->workspace_id === $user->current_workspace_id && $m->workspace !== null)
                ?? $memberships->filter(fn (Membership $m): bool => $m->workspace !== null)->sortBy('created_at')->first();

            if ($membership === null) {
                if ($isApi || $request->expectsJson()) {
                    throw DomainException::make('NO_WORKSPACE', __('Create or join a workspace first.'), 409);
                }

                return redirect()->route('onboarding');
            }

            if ($user->current_workspace_id !== $membership->workspace_id) {
                $user->forceFill(['current_workspace_id' => $membership->workspace_id])->saveQuietly();
            }
        }

        $workspace = $membership->workspace;

        if (! $workspace->isActive() && ! $user->isPlatformAdmin()) {
            throw DomainException::make('WORKSPACE_SUSPENDED', __('This workspace is suspended.'), 403);
        }

        CurrentWorkspace::set($workspace, $membership->role);

        return $next($request);
    }
}
