<?php

declare(strict_types=1);

/*
| Couriers web routes. Owned by the couriers feature agent.
| Auto-loaded by routes/web.php inside middleware [auth, verified, workspace]. Names "couriers.*".
| The public courier webhook (POST /webhooks/couriers/{courier}) is registered by CouriersServiceProvider.
*/

use App\Http\Controllers\Web\Couriers\ConsignmentController;
use App\Http\Controllers\Web\Couriers\CourierAccountController;
use App\Http\Controllers\Web\Couriers\CourierSettingsController;
use App\Http\Controllers\Web\Couriers\CourierSettingsPageController;
use App\Http\Controllers\Web\Couriers\RiskController;
use Illuminate\Support\Facades\Route;

Route::name('couriers.')->group(function (): void {
    Route::get('settings/couriers', CourierSettingsPageController::class)->name('index');

    Route::post('couriers/accounts', [CourierAccountController::class, 'store'])->name('accounts.store');
    Route::patch('couriers/accounts/{account}', [CourierAccountController::class, 'update'])->name('accounts.update');
    Route::delete('couriers/accounts/{account}', [CourierAccountController::class, 'destroy'])->name('accounts.destroy');
    Route::post('couriers/accounts/{account}/test', [CourierAccountController::class, 'test'])->name('accounts.test');

    Route::patch('couriers/settings', [CourierSettingsController::class, 'update'])->name('settings.update');
    Route::put('couriers/rules', [CourierSettingsController::class, 'rules'])->name('rules.update');
    Route::post('couriers/rules/simulate', [CourierSettingsController::class, 'simulate'])->name('rules.simulate');
    Route::put('couriers/rates', [CourierSettingsController::class, 'rates'])->name('rates.update');

    Route::get('orders/{order}/courier', [ConsignmentController::class, 'panel'])->name('orders.panel');
    Route::post('orders/{order}/courier/book', [ConsignmentController::class, 'store'])->name('orders.book');
    Route::post('couriers/consignments/{consignment}/sync', [ConsignmentController::class, 'sync'])->name('consignments.sync');
    Route::post('couriers/consignments/{consignment}/cancel', [ConsignmentController::class, 'cancel'])->name('consignments.cancel');

    Route::post('couriers/risk', [RiskController::class, 'check'])->name('risk.check');
    Route::get('couriers/risk/contacts/{contact}', [RiskController::class, 'contact'])->name('risk.contact');
    Route::get('couriers/risk/phone', [RiskController::class, 'phone'])->name('risk.phone');
});
