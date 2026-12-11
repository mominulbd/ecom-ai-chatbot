<?php

declare(strict_types=1);

namespace App\Providers;

use App\Enums\MemberRole;
use App\Models\User;
use App\Models\Workspace;
use App\Services\Ai\AiGateway;
use App\Support\Tenancy\CurrentWorkspace;
use Carbon\CarbonImmutable;
use Dedoc\Scramble\Scramble;
use Dedoc\Scramble\Support\Generator\OpenApi;
use Dedoc\Scramble\Support\Generator\SecurityScheme;
use Illuminate\Auth\Events\Login;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Routing\Route;
use Illuminate\Support\Facades\Date;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;
use Illuminate\Support\Str;
use Illuminate\Validation\Rules\Password;

class AppServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        // Reset per request / per queued job.
        $this->app->scoped(CurrentWorkspace::class);
        $this->app->scoped(AiGateway::class);
    }

    public function boot(): void
    {
        $this->configureDefaults();
        $this->configureGates();
        $this->configureRateLimiting();
        $this->configureApiDocs();

        Event::listen(Login::class, static function (Login $event): void {
            if ($event->user instanceof User) {
                $event->user->forceFill(['last_login_at' => now()])->saveQuietly();
            }
        });
    }

    protected function configureDefaults(): void
    {
        Date::use(CarbonImmutable::class);

        DB::prohibitDestructiveCommands(
            app()->isProduction(),
        );

        Password::defaults(fn (): ?Password => app()->isProduction()
            ? Password::min(12)
                ->mixedCase()
                ->letters()
                ->numbers()
                ->symbols()
                ->uncompromised()
            : null,
        );
    }

    /**
     * Workspace-role gates. Each takes an optional workspace and defaults to CurrentWorkspace.
     *
     *     Gate::authorize('manage-workspace');        // owner | admin
     *     $user->can('manage-team', $workspace);      // owner | admin
     *     $user->can('owner-workspace');              // owner only (delete, transfer ownership)
     *     $user->can('access-workspace', $ws);        // any member
     *     Gate::allows('platform-admin');
     */
    protected function configureGates(): void
    {
        $role = static function (User $user, ?Workspace $workspace): ?MemberRole {
            $workspace ??= CurrentWorkspace::find();
            if ($workspace === null) {
                return null;
            }

            if (CurrentWorkspace::id() === $workspace->getKey() && CurrentWorkspace::role() !== null) {
                return CurrentWorkspace::role();
            }

            return $user->roleIn($workspace);
        };

        Gate::define('access-workspace', fn (User $user, ?Workspace $workspace = null): bool => $role($user, $workspace) !== null);
        Gate::define('manage-workspace', fn (User $user, ?Workspace $workspace = null): bool => $role($user, $workspace)?->canManageWorkspace() ?? false);
        Gate::define('manage-team', fn (User $user, ?Workspace $workspace = null): bool => $role($user, $workspace)?->canManageTeam() ?? false);
        Gate::define('owner-workspace', fn (User $user, ?Workspace $workspace = null): bool => $role($user, $workspace)?->isOwner() ?? false);
        Gate::define('platform-admin', fn (User $user): bool => $user->isPlatformAdmin());
    }

    protected function configureRateLimiting(): void
    {
        // Mobile login / Google sign-in: 5 per minute per email + IP.
        RateLimiter::for('api-login', static fn (Request $request): Limit => Limit::perMinute(5)
            ->by(Str::lower((string) $request->input('email', 'google')).'|'.$request->ip()));

        // Register / forgot password: 10 per minute per IP.
        RateLimiter::for('api-auth', static fn (Request $request): Limit => Limit::perMinute(10)->by((string) $request->ip()));

        // Default API limiter (for `throttle:api` in feature routes).
        RateLimiter::for('api', static fn (Request $request): Limit => Limit::perMinute(120)
            ->by((string) ($request->user()?->getAuthIdentifier() ?? $request->ip())));
    }

    protected function configureApiDocs(): void
    {
        Scramble::configure()
            ->routes(static fn (Route $route): bool => Str::startsWith($route->uri, 'api/v1/'))
            ->withDocumentTransformers(static function (OpenApi $openApi): void {
                $openApi->secure(SecurityScheme::http('bearer'));
            });
    }
}
