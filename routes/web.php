<?php

declare(strict_types=1);

use App\Http\Controllers\Auth\GoogleController;
use App\Http\Controllers\Web\Core\LocaleController;
use App\Http\Controllers\Web\Core\SwitchWorkspaceController;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| Core web routes (backend core owns this file)
|--------------------------------------------------------------------------
|
| Feature routes do NOT go here. They are auto-loaded:
|   routes/web/*.php    inside middleware [auth, verified, workspace]
|   routes/admin/*.php  inside prefix "admin", name "admin.", middleware [auth, verified, platform.admin]
|
*/

// Public pages (landing `home`, privacy, terms, data deletion, invite links): owned by the workspace
// feature in routes/public/workspace.php (required at the end of this file so it can also replace the
// `onboarding` placeholder above).

// UI language switch (guests too).
Route::post('locale', LocaleController::class)->name('locale.update');

// Google sign-in (Socialite).
Route::middleware('guest')->group(function (): void {
    Route::get('auth/google/redirect', [GoogleController::class, 'redirect'])->name('auth.google.redirect');
    Route::get('auth/google/callback', [GoogleController::class, 'callback'])->name('auth.google.callback');
});

// Signed in, but no workspace context required.
Route::middleware(['auth', 'verified'])->group(function (): void {
    // Placeholder target for the NO_WORKSPACE redirect; the workspace feature replaces the page.
    Route::inertia('onboarding', 'workspace/onboarding')->name('onboarding');

    Route::post('workspaces/{workspace}/switch', SwitchWorkspaceController::class)->name('workspaces.switch');
});

require __DIR__.'/settings.php';

// Feature routes (auto-loaded).
Route::middleware(['auth', 'verified', 'workspace'])->group(function (): void {
    foreach (glob(__DIR__.'/web/*.php') ?: [] as $file) {
        require $file;
    }
});

Route::prefix('admin')->name('admin.')->middleware(['auth', 'verified', 'platform.admin', 'admin.secure', 'admin.permission'])->group(function (): void {
    foreach (glob(__DIR__.'/admin/*.php') ?: [] as $file) {
        require $file;
    }
});

// Workspace feature: public pages + routes that run without a workspace (onboarding, invitations).
require __DIR__.'/public/workspace.php';

// Admin console invite accept flow (outside /admin: the invitee is not an admin yet; guests allowed).
require __DIR__.'/admin-invite.php';
