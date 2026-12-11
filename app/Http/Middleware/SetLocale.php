<?php

declare(strict_types=1);

namespace App\Http\Middleware;

use App\Enums\Locale;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Symfony\Component\HttpFoundation\Response;

/**
 * UI language: user.locale → session('locale') → Accept-Language (API) → `bn`.
 */
final class SetLocale
{
    public const string SESSION_KEY = 'locale';

    public function handle(Request $request, Closure $next): Response
    {
        $locale = $request->user()?->locale->value
            ?? ($request->hasSession() ? $request->session()->get(self::SESSION_KEY) : null)
            ?? ($request->is('api/*') ? $request->getPreferredLanguage(Locale::values()) : null)
            ?? Locale::Bn->value;

        if (Locale::tryFrom((string) $locale) === null) {
            $locale = Locale::Bn->value;
        }

        app()->setLocale($locale);
        Carbon::setLocale($locale);

        return $next($request);
    }
}
