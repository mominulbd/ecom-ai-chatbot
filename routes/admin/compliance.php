<?php

declare(strict_types=1);

use App\Http\Controllers\Web\Workspace\Admin\ComplianceController;
use Illuminate\Support\Facades\Route;

/*
| Admin console · Compliance (data requests). Prefix /admin, names "admin.", admin middleware stack.
| GET = view, POST = edit (EnsureAdminPermission maps admin.compliance.* to the compliance module).
*/

Route::prefix('compliance')->name('compliance.')->controller(ComplianceController::class)->group(function (): void {
    Route::get('/', 'index')->name('index');
    Route::get('export', 'export')->name('export');
    Route::post('requests/{dataRequest}/rerun', 'rerun')->name('rerun');
    Route::post('requests/{dataRequest}/resolve', 'resolve')->name('resolve');
});
