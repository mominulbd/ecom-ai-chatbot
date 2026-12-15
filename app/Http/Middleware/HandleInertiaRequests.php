<?php

declare(strict_types=1);

namespace App\Http\Middleware;

use App\Actions\Inbox\InboxCounts;
use App\Http\Resources\Core\UserResource;
use App\Http\Resources\Core\WorkspaceResource;
use App\Models\User;
use App\Services\Billing\Entitlements;
use App\Services\Billing\UsageProp;
use App\Services\Platform\Incident;
use App\Services\Workspace\Impersonation;
use App\Services\Workspace\NotificationCounter;
use App\Support\Features;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Http\Request;
use Inertia\Middleware;
use Throwable;

/**
 * Shared Inertia props (all lazy, resolved after the `workspace` middleware ran):
 *
 *   name, locale ('bn'|'en'), sidebarOpen
 *   auth.user        UserResource | null
 *   workspace        WorkspaceResource (+ role) | null   — the current workspace
 *   workspaces       WorkspaceResource[] (+ role)        — for the switcher
 *   features         { [flagKey]: bool }                  — evaluated for the current workspace
 *   flash.toast      { type: 'success'|'error'|'info'|'warning', message: string, code?: string } | null
 *   reverb           { key, host, port, scheme }          — Laravel Echo config
 *   counters         { notifications?: int, ... }         — sidebar/bell counters (domains append keys)
 *   impersonation    { workspace_name, ticket?, ends_at?, stop_url? } | null — support view banner
 *   platform_incident { id, code, severity, title, message, ... } | null — active platform incident banner
 *                    (Admin → System health; tenant pages only, cached 30 s)
 */
class HandleInertiaRequests extends Middleware
{
    protected $rootView = 'app';

    public function version(Request $request): ?string
    {
        return parent::version($request);
    }

    /**
     * @return array<string, mixed>
     */
    public function share(Request $request): array
    {
        return [
            ...parent::share($request),
            'name' => config('app.name'),
            'locale' => fn (): string => app()->getLocale(),
            'auth' => [
                'user' => fn (): ?array => $request->user() instanceof User
                    ? UserResource::make($request->user())->resolve($request)
                    : null,
            ],
            'workspace' => fn (): ?array => CurrentWorkspace::check()
                ? WorkspaceResource::make(CurrentWorkspace::get())->resolve($request)
                : null,
            'workspaces' => fn (): array => $request->user() instanceof User
                ? WorkspaceResource::collection($request->user()->workspaces()->orderBy('name')->get())->resolve($request)
                : [],
            'features' => fn (): array => CurrentWorkspace::check() ? Features::forWorkspace(CurrentWorkspace::get()) : [],
            'flash' => [
                'toast' => fn (): ?array => self::toast($request->session()->get('toast')),
            ],
            'reverb' => [
                'key' => config('broadcasting.connections.reverb.key'),
                'host' => config('broadcasting.connections.reverb.options.host'),
                'port' => (int) config('broadcasting.connections.reverb.options.port'),
                'scheme' => config('broadcasting.connections.reverb.options.scheme'),
            ],
            // Domains append their counter keys here (null values are dropped).
            'counters' => fn (): array => array_filter([
                'notifications' => NotificationCounter::forRequest($request),
                // Inbox domain: unread open conversations + unreplied comments.
                ...(CurrentWorkspace::check() && $request->user() instanceof User
                    ? app(InboxCounts::class)->counters($request->user())
                    : []),
            ], fn ($value): bool => $value !== null),
            'impersonation' => fn (): ?array => Impersonation::sharedProp($request),
            'platform_incident' => fn (): ?array => self::platformIncident($request),
            // Billing domain: AI-reply usage for the top-bar usage chip (+ plan/pass for the sidebar plan chip). Cached 30 s.
            'usage' => fn (): ?array => CurrentWorkspace::check() && class_exists(Entitlements::class)
                ? UsageProp::forWorkspace(CurrentWorkspace::get())
                : null,
            'sidebarOpen' => ! $request->hasCookie('sidebar_state') || $request->cookie('sidebar_state') === 'true',
        ];
    }

    /**
     * Active platform incident banner for tenant pages (null on admin pages, when there is no incident,
     * the banner toggle is off, or the incidents table is not there yet).
     *
     * @return array<string, mixed>|null
     */
    private static function platformIncident(Request $request): ?array
    {
        if ($request->is('admin', 'admin/*') || ! $request->user() instanceof User) {
            return null;
        }

        try {
            return Incident::banner(app()->getLocale());
        } catch (Throwable) {
            return null;
        }
    }

    /**
     * Normalize `->with('toast', 'Saved')` and `->with('toast', ['type' => 'error', 'message' => …])`.
     *
     * @return array{type: string, message: string, description?: string, code?: string}|null
     */
    public static function toast(mixed $toast): ?array
    {
        if (is_string($toast) && $toast !== '') {
            return ['type' => 'success', 'message' => $toast];
        }

        if (is_array($toast) && isset($toast['message'])) {
            $out = ['type' => (string) ($toast['type'] ?? 'success'), 'message' => (string) $toast['message']];
            if (isset($toast['description'])) {
                $out['description'] = (string) $toast['description'];
            }
            if (isset($toast['code'])) {
                $out['code'] = (string) $toast['code'];
            }

            return $out;
        }

        return null;
    }
}
