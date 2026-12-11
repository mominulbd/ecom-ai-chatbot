<?php

declare(strict_types=1);

namespace App\Services\Workspace;

use App\Enums\ActorType;
use App\Enums\ImpersonationMode;
use App\Enums\PlatformRole;
use App\Exceptions\DomainException;
use App\Models\ImpersonationSession;
use App\Models\User;
use App\Models\Workspace;
use App\Support\Audit;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/**
 * Support impersonation (admin console, Figma 19 · Impersonation 34:127407).
 *
 * - A platform admin starts a time-boxed session (15/30/60 min) with a required reason, an optional ticket
 *   and a mode (read-only by default; write needs the super_admin platform role).
 * - One active session per admin: starting a new one ends the previous one.
 * - The session id lives in the web session under `impersonation_id`; Audit::record() picks it up, so every
 *   audited action and page view during the session is linked to it and visible in the tenant's audit log.
 * - ResolveWorkspace asks `active()` and resolves the impersonated workspace for the admin; read-only
 *   sessions reject mutations with 403 IMPERSONATION_READ_ONLY (`assertWritable()`).
 */
final class Impersonation
{
    public const string SESSION_KEY = 'impersonation_id';

    /** @var list<int> */
    public const array DURATIONS = [15, 30, 60];

    /**
     * The `impersonation` shared Inertia prop for the shell banner, or null when not impersonating.
     *
     * @return array{workspace_name: string, ticket?: string|null, ends_at?: string|null, stop_url?: string, mode?: string}|null
     */
    public static function sharedProp(Request $request): ?array
    {
        $session = self::active($request);

        if ($session === null) {
            return null;
        }

        $workspace = CurrentWorkspace::bypass(fn (): ?Workspace => $session->workspace()->first());

        return [
            'workspace_name' => (string) $workspace?->name,
            'ticket' => $session->ticket_ref,
            'ends_at' => $session->expires_at->toIso8601String(),
            'mode' => $session->mode->value,
            'stop_url' => route('admin.impersonation.stop'),
        ];
    }

    /**
     * The admin's active (not ended, not expired) impersonation session for this request, if any.
     */
    public static function active(Request $request): ?ImpersonationSession
    {
        $user = $request->user();

        if (! $user instanceof User || ! $user->isPlatformAdmin() || ! $request->hasSession()) {
            return null;
        }

        $id = $request->session()->get(self::SESSION_KEY);

        if (! is_string($id) || $id === '') {
            return null;
        }

        if ($request->attributes->has('impersonation.session')) {
            return $request->attributes->get('impersonation.session');
        }

        $session = ImpersonationSession::query()
            ->whereKey($id)
            ->where('admin_user_id', $user->getKey())
            ->whereNull('ended_at')
            ->first();

        if ($session !== null && $session->expires_at->isPast()) {
            self::close($session, 'expired');
            $session = null;
        }

        if ($session === null) {
            $request->session()->forget(self::SESSION_KEY);
        }

        $request->attributes->set('impersonation.session', $session);

        return $session;
    }

    /**
     * Called by ResolveWorkspace while impersonating: block mutations in read-only mode and record page views.
     */
    public static function guard(Request $request, ImpersonationSession $session): void
    {
        $safe = in_array($request->method(), ['GET', 'HEAD', 'OPTIONS'], true);

        if (! $safe && $session->mode === ImpersonationMode::ReadOnly) {
            throw DomainException::make('IMPERSONATION_READ_ONLY', __('Read-only support session: changes are disabled.'), 403);
        }

        if ($request->isMethod('GET') && ! $request->header('X-Inertia-Partial-Data')) {
            Audit::record('impersonation.page_view', $session, ['path' => '/'.ltrim($request->path(), '/')],
                actor: ActorType::PlatformAdmin, workspaceId: $session->workspace_id);
        } elseif (! $safe) {
            Audit::record('impersonation.write', $session, ['method' => $request->method(), 'path' => '/'.ltrim($request->path(), '/')],
                actor: ActorType::PlatformAdmin, workspaceId: $session->workspace_id);
        }
    }

    /**
     * Start a session for the admin. Ends the admin's other open sessions first.
     *
     * @param  array{reason: string, ticket_ref?: string|null, mode?: string|null, duration_min?: int|null}  $data
     */
    public static function start(Request $request, User $admin, Workspace $workspace, array $data): ImpersonationSession
    {
        $mode = ImpersonationMode::tryFrom((string) ($data['mode'] ?? '')) ?? ImpersonationMode::ReadOnly;

        if ($mode === ImpersonationMode::Write && $admin->platformAdmin()->first()?->role !== PlatformRole::SuperAdmin) {
            throw DomainException::make('IMPERSONATION_WRITE_FORBIDDEN', __('Write access requires the Super Admin role.'), 403);
        }

        $minutes = in_array((int) ($data['duration_min'] ?? 30), self::DURATIONS, true) ? (int) ($data['duration_min'] ?? 30) : 30;

        $session = DB::transaction(function () use ($admin, $workspace, $data, $mode, $minutes): ImpersonationSession {
            ImpersonationSession::query()
                ->where('admin_user_id', $admin->getKey())
                ->whereNull('ended_at')
                ->lockForUpdate()
                ->get()
                ->each(fn (ImpersonationSession $open) => self::close($open, 'superseded'));

            $now = now();

            /** @var ImpersonationSession $session */
            $session = ImpersonationSession::query()->create([
                'admin_user_id' => $admin->getKey(),
                'workspace_id' => $workspace->getKey(),
                'mode' => $mode,
                'reason' => $data['reason'],
                'ticket_ref' => $data['ticket_ref'] ?? null,
                'started_at' => $now,
                'expires_at' => $now->addMinutes($minutes),
            ]);

            Audit::record('admin.impersonation_started', $session, [
                'mode' => $mode->value,
                'duration_min' => $minutes,
                'ticket_ref' => $data['ticket_ref'] ?? null,
                'expires_at' => $session->expires_at->toIso8601String(),
            ], reason: $data['reason'], actor: ActorType::PlatformAdmin, workspaceId: $workspace->getKey());

            return $session;
        });

        $request->session()->put(self::SESSION_KEY, $session->getKey());
        $request->attributes->set('impersonation.session', $session);
        $admin->forceFill(['current_workspace_id' => $workspace->getKey()])->saveQuietly();

        return $session;
    }

    /**
     * End a session (idempotent). An expired session is closed at its expiry time.
     */
    public static function end(Request $request, ImpersonationSession $session, string $endedBy = 'admin'): ImpersonationSession
    {
        if ($session->ended_at === null) {
            self::close($session, $endedBy);
        }

        if ($request->hasSession() && $request->session()->get(self::SESSION_KEY) === $session->getKey()) {
            $request->session()->forget(self::SESSION_KEY);
            $request->attributes->remove('impersonation.session');

            $user = $request->user();
            if ($user instanceof User && $user->current_workspace_id === $session->workspace_id && ! $user->isMemberOf($session->workspace_id)) {
                $user->forceFill(['current_workspace_id' => null])->saveQuietly();
            }
        }

        return $session->refresh();
    }

    private static function close(ImpersonationSession $session, string $endedBy): void
    {
        $endedAt = $session->expires_at->isPast() ? $session->expires_at : now();
        $session->forceFill(['ended_at' => $endedAt])->save();

        Audit::record('admin.impersonation_ended', $session, [
            'ended_by' => $endedBy,
            'duration_sec' => (int) $session->started_at->diffInSeconds($endedAt),
        ], actor: ActorType::PlatformAdmin, workspaceId: $session->workspace_id);
    }
}
