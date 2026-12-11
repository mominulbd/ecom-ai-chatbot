<?php

declare(strict_types=1);

use App\Http\Controllers\Web\Workspace\SettingsController;
use Illuminate\Support\Facades\Route;

// Workspace settings (Figma 15). `GET /settings` replaces the starter's redirect to /settings/profile.
Route::prefix('settings')->name('workspace.settings.')->controller(SettingsController::class)->group(function (): void {
    Route::get('/', 'index')->name('index');
    Route::get('business', 'business')->name('business.edit');
    Route::get('workspace', 'workspace')->name('workspace.edit');
    Route::get('region', 'region')->name('region.edit');
    Route::patch('workspace', 'update')->name('update');
    Route::get('notifications', 'notifications')->name('notifications.edit');
    Route::patch('notifications', 'updateNotifications')->name('notifications.update');
    Route::get('usage', 'usage')->name('usage');
    Route::get('data-privacy', 'dataPrivacy')->name('data.edit');
    Route::delete('workspace', 'destroy')->name('destroy');
});
