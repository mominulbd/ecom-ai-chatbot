<?php

declare(strict_types=1);

namespace App\Support\Tenancy;

use App\Enums\MemberRole;
use App\Exceptions\DomainException;
use App\Models\Workspace;
use Closure;

/**
 * The workspace the current request / job / command acts in.
 *
 * Registered as a *scoped* singleton (reset per request and per queued job). Static helpers read and
 * write that instance:
 *
 *     CurrentWorkspace::get();              // Workspace (409 NO_WORKSPACE when none is set)
 *     CurrentWorkspace::id();               // ?string
 *     CurrentWorkspace::role();             // ?MemberRole of the acting user
 *     CurrentWorkspace::set($ws, $role);
 *     CurrentWorkspace::runAs($ws, fn () => ...);   // temporarily switch, then restore
 *     CurrentWorkspace::bypass(fn () => ...);       // platform/admin code: no tenant scope inside
 *
 * Tenant models (BelongsToWorkspace) are scoped to `id()`. When no workspace is set and the scope is
 * not bypassed, tenant queries return nothing (fail closed).
 */
final class CurrentWorkspace
{
    private ?Workspace $workspace = null;

    private ?MemberRole $role = null;

    private int $bypassDepth = 0;

    private static function state(): self
    {
        return app(self::class);
    }

    /**
     * The current workspace. Throws a 409 NO_WORKSPACE domain exception when none is set.
     */
    public static function get(): Workspace
    {
        return self::state()->workspace
            ?? throw DomainException::make('NO_WORKSPACE', __('No workspace selected.'), 409);
    }

    public static function find(): ?Workspace
    {
        return self::state()->workspace;
    }

    public static function id(): ?string
    {
        return self::state()->workspace?->getKey();
    }

    public static function check(): bool
    {
        return self::state()->workspace !== null;
    }

    /**
     * The acting user's role in the current workspace (null for jobs/system context).
     */
    public static function role(): ?MemberRole
    {
        return self::state()->role;
    }

    public static function set(Workspace|string|null $workspace, ?MemberRole $role = null): void
    {
        $state = self::state();
        $state->workspace = is_string($workspace)
            ? Workspace::query()->findOrFail($workspace)
            : $workspace;
        $state->role = $state->workspace === null ? null : $role;
    }

    public static function clear(): void
    {
        self::set(null);
    }

    /**
     * Run the callback inside another workspace and restore the previous context afterwards.
     *
     * @template T
     *
     * @param  Closure(Workspace): T  $callback
     * @return T
     */
    public static function runAs(Workspace|string $workspace, Closure $callback, ?MemberRole $role = null): mixed
    {
        $state = self::state();
        [$previous, $previousRole] = [$state->workspace, $state->role];

        self::set($workspace, $role);

        try {
            return $callback(self::get());
        } finally {
            $state->workspace = $previous;
            $state->role = $previousRole;
        }
    }

    /**
     * Disable the tenant scope inside the callback only. Never use this in workspace-facing code.
     *
     * @template T
     *
     * @param  Closure(): T  $callback
     * @return T
     */
    public static function bypass(Closure $callback): mixed
    {
        $state = self::state();
        $state->bypassDepth++;

        try {
            return $callback();
        } finally {
            $state->bypassDepth--;
        }
    }

    /**
     * Disable the tenant scope for the rest of the request (used by the platform-admin middleware).
     */
    public static function bypassForRequest(): void
    {
        self::state()->bypassDepth++;
    }

    public static function isBypassed(): bool
    {
        return self::state()->bypassDepth > 0;
    }
}
