<?php

declare(strict_types=1);

use App\Exceptions\ApiExceptionRenderer;
use App\Exceptions\DomainException;
use App\Http\Controllers\Web\Workspace\ErrorPageController;
use App\Http\Middleware\EnsureAdminPermission;
use App\Http\Middleware\EnsureAdminSecurity;
use App\Http\Middleware\EnsurePlatformAdmin;
use App\Http\Middleware\HandleAppearance;
use App\Http\Middleware\HandleInertiaRequests;
use App\Http\Middleware\ResolveWorkspace;
use App\Http\Middleware\SetLocale;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Middleware\AddLinkHeadersForPreloadedAssets;
use Illuminate\Http\Request;
use Illuminate\Routing\Middleware\SubstituteBindings;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        channels: __DIR__.'/../routes/channels.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware): void {
        $middleware->encryptCookies(except: ['appearance', 'sidebar_state']);

        // Behind Caddy in production: trust private-network proxies so client IPs (throttling, audit) are correct.
        $middleware->trustProxies(at: ['10.0.0.0/8', '172.16.0.0/12', '192.168.0.0/16', '127.0.0.1']);

        $middleware->web(append: [
            HandleAppearance::class,
            SetLocale::class,
            HandleInertiaRequests::class,
            AddLinkHeadersForPreloadedAssets::class,
        ]);

        $middleware->api(append: [
            SetLocale::class,
        ]);

        $middleware->alias([
            'workspace' => ResolveWorkspace::class,
            'platform.admin' => EnsurePlatformAdmin::class,
            'admin.secure' => EnsureAdminSecurity::class,
            'admin.permission' => EnsureAdminPermission::class,
        ]);

        // The workspace must be resolved before route model binding so that tenant-scoped
        // bindings from another workspace 404. (Authentication already runs before both.)
        $middleware->prependToPriorityList(before: SubstituteBindings::class, prepend: ResolveWorkspace::class);
        $middleware->prependToPriorityList(before: SubstituteBindings::class, prepend: EnsurePlatformAdmin::class);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        $exceptions->shouldRenderJsonWhen(
            fn (Request $request) => ApiExceptionRenderer::wantsJson($request),
        );

        $exceptions->render((new ApiExceptionRenderer)(...));

        $exceptions->dontReport([DomainException::class]);

        // Workspace feature: Inertia error pages (403/404/429/500/503) for browser GETs when APP_DEBUG is off.
        $exceptions->respond(ErrorPageController::respond(...));
    })->create();
