<?php

declare(strict_types=1);

/*
| Couriers API routes. Owned by the couriers feature agent.
| Auto-loaded by routes/api.php: prefix /api/v1, names "api.v1.", middleware [auth:sanctum, workspace].
*/

use App\Http\Controllers\Api\V1\Couriers\ConsignmentController;
use App\Http\Controllers\Api\V1\Couriers\CourierAccountController;
use App\Http\Controllers\Api\V1\Couriers\CourierSettingsController;
use App\Http\Controllers\Api\V1\Couriers\RiskController;
use Illuminate\Support\Facades\Route;

Route::name('couriers.')->group(function (): void {
    Route::get('couriers/overview', [CourierSettingsController::class, 'overview'])->name('overview');
    Route::patch('couriers/settings', [CourierSettingsController::class, 'update'])->name('settings.update');
    Route::put('couriers/rules', [CourierSettingsController::class, 'rules'])->name('rules.update');
    Route::post('couriers/rules/simulate', [CourierSettingsController::class, 'simulate'])->name('rules.simulate');
    Route::put('couriers/rates', [CourierSettingsController::class, 'rates'])->name('rates.update');

    Route::post('couriers/accounts/{account}/test', [CourierAccountController::class, 'test'])->name('accounts.test');
    Route::apiResource('couriers/accounts', CourierAccountController::class)->parameters(['accounts' => 'account'])->names('accounts');

    Route::get('couriers/consignments', [ConsignmentController::class, 'index'])->name('consignments.index');
    Route::get('couriers/consignments/{consignment}', [ConsignmentController::class, 'show'])->name('consignments.show');
    Route::post('couriers/consignments/{consignment}/sync', [ConsignmentController::class, 'sync'])->name('consignments.sync');
    Route::post('couriers/consignments/{consignment}/cancel', [ConsignmentController::class, 'cancel'])->name('consignments.cancel');
    Route::get('orders/{order}/courier', [ConsignmentController::class, 'panel'])->name('orders.panel');
    Route::post('orders/{order}/courier/book', [ConsignmentController::class, 'store'])->name('orders.book');

    Route::post('couriers/risk', [RiskController::class, 'check'])->name('risk.check');
    Route::get('couriers/risk/phone', [RiskController::class, 'phone'])->name('risk.phone');
    Route::get('couriers/risk/contacts/{contact}', [RiskController::class, 'contact'])->name('risk.contact');
});
