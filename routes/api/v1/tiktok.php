<?php

declare(strict_types=1);

use App\Http\Controllers\Api\V1\TikTok\TikTokController;
use Illuminate\Support\Facades\Route;

/*
| TikTok domain (mobile API). Prefix /api/v1, [auth:sanctum, workspace]. Names: api.v1.tiktok.*
*/

Route::prefix('tiktok')->name('tiktok.')->group(function (): void {
    Route::get('/', [TikTokController::class, 'status'])->name('status');
    Route::post('connect-url', [TikTokController::class, 'connectUrl'])->name('connect-url');
    Route::patch('settings', [TikTokController::class, 'settings'])->name('settings.update');
    Route::post('sync', [TikTokController::class, 'sync'])->name('sync');
    Route::delete('/', [TikTokController::class, 'disconnect'])->name('disconnect');

    Route::get('videos', [TikTokController::class, 'videos'])->name('videos.index');
    Route::get('comments', [TikTokController::class, 'comments'])->name('comments.index');
    Route::post('comments/{comment}/reply', [TikTokController::class, 'reply'])->name('comments.reply');
    Route::post('comments/{comment}/hide', [TikTokController::class, 'hide'])->name('comments.hide');
    Route::post('comments/{comment}/suggest', [TikTokController::class, 'suggest'])->name('comments.suggest');
    Route::get('conversations/{conversation}/window', [TikTokController::class, 'window'])->name('conversations.window');
});
