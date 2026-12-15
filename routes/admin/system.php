<?php

declare(strict_types=1);

use App\Http\Controllers\Web\Platform\IncidentController;
use App\Http\Controllers\Web\Platform\SystemHealthController;
use Illuminate\Support\Facades\Route;

/*
| Admin → System health (spec §6.3 #20). Auto-loaded inside prefix /admin, names "admin.",
| middleware [auth, verified, platform.admin, admin.secure, admin.permission]. Module "system".
| Loaded before routes/admin/workspace.php (glob order), so it wins over the {module} coming-soon route.
*/

Route::get('system', [SystemHealthController::class, 'index'])->name('system.index');
Route::post('system/refresh', [SystemHealthController::class, 'refresh'])->name('system.refresh');

Route::post('system/incidents', [IncidentController::class, 'store'])->name('system.incidents.store');
Route::patch('system/incidents/{incident}', [IncidentController::class, 'update'])->name('system.incidents.update');
Route::post('system/incidents/{incident}/updates', [IncidentController::class, 'post'])->name('system.incidents.updates.store');
Route::put('system/incidents/{incident}/banner', [IncidentController::class, 'banner'])->name('system.incidents.banner');
Route::post('system/incidents/{incident}/resolve', [IncidentController::class, 'resolve'])->name('system.incidents.resolve');
