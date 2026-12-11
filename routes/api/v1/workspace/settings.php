<?php

declare(strict_types=1);

use App\Http\Controllers\Api\V1\Workspace\SettingsController;
use Illuminate\Support\Facades\Route;

Route::prefix('settings')->name('workspace.settings.')->controller(SettingsController::class)->group(function (): void {
    Route::get('/', 'show')->name('show');
    Route::patch('/', 'update')->name('update');
    Route::get('notifications', 'notifications')->name('notifications.show');
    Route::patch('notifications', 'updateNotifications')->name('notifications.update');
    Route::get('usage', 'usage')->name('usage');
    Route::delete('workspace', 'destroy')->name('destroy');
});
