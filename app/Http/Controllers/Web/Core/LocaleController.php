<?php

declare(strict_types=1);

namespace App\Http\Controllers\Web\Core;

use App\Http\Controllers\Controller;
use App\Http\Middleware\SetLocale;
use App\Http\Requests\Auth\SetLocaleRequest;
use Illuminate\Http\RedirectResponse;

class LocaleController extends Controller
{
    /**
     * Switch the UI language (bn | en): stored on the user (if signed in) and in the session.
     */
    public function __invoke(SetLocaleRequest $request): RedirectResponse
    {
        $locale = $request->validated('locale');

        $request->session()->put(SetLocale::SESSION_KEY, $locale);
        $request->user()?->forceFill(['locale' => $locale])->save();

        return back();
    }
}
