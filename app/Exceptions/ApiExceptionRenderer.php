<?php

declare(strict_types=1);

namespace App\Exceptions;

use Illuminate\Auth\AuthenticationException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpKernel\Exception\HttpExceptionInterface;
use Throwable;

/**
 * Error envelope for the API: `{message, code, errors?}`; Inertia/web: DomainException → flash toast.
 *
 * Codes: VALIDATION_FAILED 422, UNAUTHENTICATED 401, FORBIDDEN 403, NOT_FOUND 404, RATE_LIMITED 429,
 * METHOD_NOT_ALLOWED 405, CONFLICT 409, SERVER_ERROR 500, plus every DomainException code.
 */
final class ApiExceptionRenderer
{
    public static function wantsJson(Request $request): bool
    {
        return $request->is('api/*') || ($request->expectsJson() && ! $request->header('X-Inertia'));
    }

    public function __invoke(Throwable $e, Request $request): JsonResponse|RedirectResponse|null
    {
        if (! self::wantsJson($request)) {
            return $this->renderWeb($e, $request);
        }

        return match (true) {
            $e instanceof DomainException => response()->json($e->toArray(), $e->status),
            $e instanceof ValidationException => response()->json([
                'message' => $e->getMessage(),
                'code' => 'VALIDATION_FAILED',
                'errors' => $e->errors(),
            ], $e->status),
            $e instanceof AuthenticationException => $this->json('UNAUTHENTICATED', __('Unauthenticated.'), 401),
            $e instanceof HttpExceptionInterface => $this->http($e),
            default => $this->json(
                'SERVER_ERROR',
                config('app.debug') ? $e->getMessage() : __('Something went wrong. Please try again.'),
                500,
            ),
        };
    }

    private function renderWeb(Throwable $e, Request $request): ?RedirectResponse
    {
        // GET requests fall through to the normal error page; mutations go back with a toast.
        if (! $e instanceof DomainException || $request->isMethod('GET')) {
            return null;
        }

        return back()
            ->with('toast', ['type' => 'error', 'message' => $e->getMessage(), 'code' => $e->errorCode])
            ->withErrors($e->errors);
    }

    private function http(HttpExceptionInterface $e): JsonResponse
    {
        $status = $e->getStatusCode();

        $code = match ($status) {
            401 => 'UNAUTHENTICATED',
            403 => 'FORBIDDEN',
            404 => 'NOT_FOUND',
            405 => 'METHOD_NOT_ALLOWED',
            409 => 'CONFLICT',
            419 => 'CSRF_MISMATCH',
            429 => 'RATE_LIMITED',
            503 => 'SERVICE_UNAVAILABLE',
            default => $status >= 500 ? 'SERVER_ERROR' : 'HTTP_ERROR',
        };

        $message = match ($status) {
            403 => __('This action is unauthorized.'),
            404 => __('Not found.'),
            429 => __('Too many requests. Please slow down.'),
            default => $e->getMessage() !== '' ? $e->getMessage() : __('Something went wrong. Please try again.'),
        };

        if ($status === 403 && $e->getMessage() !== '' && $e->getMessage() !== 'This action is unauthorized.') {
            $message = $e->getMessage();
        }

        return $this->json($code, $message, $status, $e->getHeaders());
    }

    /**
     * @param  array<string, string>  $headers
     */
    private function json(string $code, string $message, int $status, array $headers = []): JsonResponse
    {
        return response()->json(['message' => $message, 'code' => $code], $status, $headers);
    }
}
