<?php

declare(strict_types=1);

use App\Http\Controllers\Web\Workspace\PublicPageController;
use Illuminate\Support\Facades\Route;

// Public site pages (guests and signed-in users). The deletion status page itself is CHANNELS'
// `data-deletion.status` (GET /data-deletion/status), rendered with workspace/public/data-deletion-status.
Route::controller(PublicPageController::class)->group(function (): void {
    Route::get('/', 'landing')->name('home');
    Route::get('privacy', 'privacy')->name('public.privacy');
    Route::get('terms', 'terms')->name('public.terms');
    Route::get('data-deletion', 'dataDeletion')->name('public.data-deletion');
});
