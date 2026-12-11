<?php

declare(strict_types=1);

use App\Http\Controllers\Web\TikTok\TikTokCommentController;
use App\Http\Controllers\Web\TikTok\TikTokController;
use App\Http\Controllers\Web\TikTok\TikTokWebhookController;
use Illuminate\Foundation\Http\Middleware\ValidateCsrfToken;
use Illuminate\Support\Facades\Route;

/*
| TikTok web routes. Owned by the TikTok feature agent. Auto-loaded inside [auth, verified, workspace].
| The OAuth callback and the webhook run without session auth / workspace (they carry their own proof).
*/

Route::post('webhooks/tiktok', TikTokWebhookController::class)
    ->withoutMiddleware(['auth', 'verified', 'workspace', ValidateCsrfToken::class])
    ->name('tiktok.webhook');

// Registered at TikTok as "<APP_URL>/tiktok/callback/" (TikTok requires the trailing slash).
Route::get('tiktok/callback', [TikTokController::class, 'callback'])
    ->withoutMiddleware(['auth', 'verified', 'workspace'])
    ->name('tiktok.callback');

Route::prefix('tiktok')->name('tiktok.')->group(function (): void {
    Route::get('/', [TikTokController::class, 'index'])->name('index');
    Route::get('status', [TikTokController::class, 'status'])->name('status');
    Route::get('connect', [TikTokController::class, 'connect'])->name('connect');
    Route::patch('settings', [TikTokController::class, 'settings'])->name('settings.update');
    Route::post('sync', [TikTokController::class, 'sync'])->name('sync');
    Route::delete('/', [TikTokController::class, 'disconnect'])->name('disconnect');

    Route::post('comments/{comment}/reply', [TikTokCommentController::class, 'reply'])->name('comments.reply');
    Route::post('comments/{comment}/hide', [TikTokCommentController::class, 'hide'])->name('comments.hide');
    Route::post('comments/{comment}/suggest', [TikTokCommentController::class, 'suggest'])->name('comments.suggest');
});
