<?php

declare(strict_types=1);

use App\Http\Controllers\Api\V1\Analytics\AnalyticsController;
use Illuminate\Support\Facades\Route;

/*
| Analytics API routes. Auto-loaded by routes/api.php: prefix /api/v1, names "api.v1.", middleware [auth:sanctum, workspace].
*/

Route::prefix('analytics')->name('analytics.')->controller(AnalyticsController::class)->group(function (): void {
    Route::get('overview', 'overview')->name('overview');
    Route::get('conversations', 'conversations')->name('conversations');
    Route::get('ai', 'ai')->name('ai');
    Route::get('sales', 'sales')->name('sales');
    Route::get('team', 'team')->name('team');
    Route::get('cost', 'cost')->name('cost');
    Route::get('export', 'export')->name('export');
});
