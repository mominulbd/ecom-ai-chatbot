<?php

declare(strict_types=1);

use App\Http\Controllers\Api\V1\Workspace\NotificationController;
use Illuminate\Support\Facades\Route;

Route::prefix('notifications')->name('workspace.notifications.')->controller(NotificationController::class)->group(function (): void {
    Route::get('/', 'index')->name('index');
    Route::get('unread-count', 'unreadCount')->name('unread-count');
    Route::post('read-all', 'readAll')->name('read-all');
    Route::post('{notification}/read', 'read')->whereUuid('notification')->name('read');
});
