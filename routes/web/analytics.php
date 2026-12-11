<?php

declare(strict_types=1);

use App\Http\Controllers\Web\Analytics\AnalyticsController;
use Illuminate\Support\Facades\Route;

/*
| Analytics web routes (Figma 12). Owned by the analytics feature agent.
| Auto-loaded by routes/web.php inside middleware [auth, verified, workspace].
*/

Route::get('analytics', [AnalyticsController::class, 'show'])->name('analytics.index');
Route::get('analytics/export', [AnalyticsController::class, 'export'])->name('analytics.export');
Route::get('analytics/{section}', [AnalyticsController::class, 'show'])
    ->whereIn('section', ['overview', 'conversations', 'ai', 'sales', 'team', 'cost'])
    ->name('analytics.show');
