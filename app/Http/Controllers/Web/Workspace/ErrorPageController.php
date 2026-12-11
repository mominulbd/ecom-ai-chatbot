<?php

declare(strict_types=1);

namespace App\Http\Controllers\Web\Workspace;

use App\Exceptions\ApiExceptionRenderer;
use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Symfony\Component\HttpFoundation\Response;
use Throwable;

/**
 * Generic error pages (Figma 17 Flow C: 403 34:133937, 404 34:134244, 500 34:134576, maintenance 34:134638).
 *
 * Wired in bootstrap/app.php with `$exceptions->respond(...)`: browser GET requests that end in one of the
 * statuses below get the Inertia page `workspace/errors/error` instead of the framework's plain page. JSON / API
 * requests are untouched (ApiExceptionRenderer still answers them), and with APP_DEBUG on the framework's debug
 * page is kept so stack traces stay visible locally.
 */
class ErrorPageController extends Controller
{
    /** @var list<int> */
    public const array STATUSES = [403, 404, 429, 500, 503];

    public static function respond(Response $response, Throwable $e, Request $request): Response
    {
        $status = $response->getStatusCode();

        if (! in_array($status, self::STATUSES, true)
            || config('app.debug')
            || ! in_array($request->method(), ['GET', 'HEAD'], true)
            || ApiExceptionRenderer::wantsJson($request)) {
            return $response;
        }

        try {
            return Inertia::render('workspace/errors/error', [
                'status' => $status,
                'support_email' => PublicPageController::SUPPORT_EMAIL,
            ])->toResponse($request)->setStatusCode($status);
        } catch (Throwable) {
            // Never let the error page itself fail (e.g. a missing Vite manifest): keep the framework response.
            return $response;
        }
    }
}
