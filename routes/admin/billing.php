<?php

declare(strict_types=1);

use App\Http\Controllers\Web\Billing\AdminBillingController;
use Illuminate\Support\Facades\Route;

/*
| Admin console billing routes. Owned by the billing feature agent.
| Prefix /admin, names "admin.", middleware [auth, verified, platform.admin] (tenant scope bypassed).
*/

Route::prefix('billing')->name('billing.')->controller(AdminBillingController::class)->group(function (): void {
    Route::get('/', 'index')->name('index');
    Route::patch('plans/{plan}', 'updatePlan')->name('plans.update');
    Route::get('workspaces/{workspace}', 'showWorkspace')->name('workspaces.show');
    Route::post('workspaces/{workspace}', 'updateWorkspace')->name('workspaces.update');
    Route::post('payments/{payment}/mark-paid', 'markPaid')->name('payments.mark-paid');
});
