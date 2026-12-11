<?php

declare(strict_types=1);

use App\Http\Controllers\Api\V1\Auth\AuthController;
use App\Http\Controllers\Api\V1\Auth\DeviceController;
use App\Http\Controllers\Api\V1\Auth\GoogleAuthController;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Broadcast;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| Mobile API v1 (backend core owns this file)
|--------------------------------------------------------------------------
|
| Prefix /api/v1, names api.v1.*. Feature routes are auto-loaded from routes/api/v1/*.php inside
| middleware [auth:sanctum, workspace] (the workspace comes from the X-Workspace-Id header).
|
*/

Route::prefix('v1')->name('api.v1.')->group(function (): void {
    Route::prefix('auth')->name('auth.')->group(function (): void {
        Route::post('register', [AuthController::class, 'register'])->middleware('throttle:api-auth')->name('register');
        Route::post('login', [AuthController::class, 'login'])->middleware('throttle:api-login')->name('login');
        Route::post('google', GoogleAuthController::class)->middleware('throttle:api-login')->name('google');
        Route::post('forgot-password', [AuthController::class, 'forgotPassword'])->middleware('throttle:api-auth')->name('forgot-password');

        Route::middleware('auth:sanctum')->group(function (): void {
            Route::post('logout', [AuthController::class, 'logout'])->name('logout');
            Route::get('me', [AuthController::class, 'me'])->name('me');
            Route::patch('me', [AuthController::class, 'updateMe'])->name('me.update');
        });
    });

    Route::middleware('auth:sanctum')->group(function (): void {
        Route::post('devices', [DeviceController::class, 'store'])->name('devices.store');
        Route::delete('devices/{device}', [DeviceController::class, 'destroy'])->name('devices.destroy');

        // Private channel auth for mobile Pusher clients (Authorization: Bearer <token>).
        Route::post('broadcasting/auth', fn (Request $request) => Broadcast::auth($request))->name('broadcasting.auth');
    });

    Route::middleware(['auth:sanctum', 'workspace'])->group(function (): void {
        foreach (glob(__DIR__.'/api/v1/*.php') ?: [] as $file) {
            require $file;
        }
    });
});
