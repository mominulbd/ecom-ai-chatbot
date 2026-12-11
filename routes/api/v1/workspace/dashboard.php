<?php

declare(strict_types=1);

use App\Http\Controllers\Api\V1\Workspace\DashboardController;
use Illuminate\Support\Facades\Route;

Route::get('dashboard', [DashboardController::class, 'show'])->name('workspace.dashboard');
Route::get('dashboard/setup', [DashboardController::class, 'setup'])->name('workspace.dashboard.setup');
