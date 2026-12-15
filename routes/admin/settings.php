<?php

declare(strict_types=1);

use App\Http\Controllers\Web\Workspace\Admin\PlatformSettingsController;
use Illuminate\Support\Facades\Route;

/*
| Admin → Platform settings (§6.3 #24). Auto-loaded inside prefix /admin, names "admin.".
| Loaded before routes/admin/workspace.php (alphabetical), so it wins over the coming-soon catch-all.
*/

Route::get('settings', [PlatformSettingsController::class, 'index'])->name('settings.index');
Route::put('settings', [PlatformSettingsController::class, 'update'])->name('settings.update');
