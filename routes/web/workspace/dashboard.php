<?php

declare(strict_types=1);

use App\Http\Controllers\Web\Workspace\DashboardController;
use Illuminate\Support\Facades\Route;

// Home dashboard (Fortify's `home` path). Figma 03 Dashboard.
Route::get('dashboard', DashboardController::class)->name('dashboard');
