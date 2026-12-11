<?php

declare(strict_types=1);

use App\Http\Controllers\Api\V1\Billing\BillingController;
use App\Http\Controllers\Api\V1\Billing\PaymentSettingsController;
use Illuminate\Support\Facades\Route;

/*
| Billing API routes. Owned by the billing feature agent.
| Auto-loaded by routes/api.php: prefix /api/v1, names "api.v1.", middleware [auth:sanctum, workspace].
*/

Route::prefix('billing')->name('billing.')->controller(BillingController::class)->group(function (): void {
    Route::get('/', 'summary')->name('summary');
    Route::get('plans', 'plans')->name('plans');
    Route::get('packs', 'packs')->name('packs');
    Route::post('quote', 'quote')->name('quote');
    Route::post('checkout', 'checkout')->name('checkout');
    Route::get('payments', 'payments')->name('payments.index');
    Route::get('payments/{payment}', 'payment')->name('payments.show');
    Route::get('invoices', 'invoices')->name('invoices.index');
    Route::get('invoices/{invoice}', 'invoice')->name('invoices.show');
    Route::get('ledger', 'ledger')->name('ledger');
    Route::patch('details', 'updateDetails')->name('details.update');
});

Route::get('payment-settings', [PaymentSettingsController::class, 'show'])->name('billing.payment-settings.show');
Route::patch('payment-settings', [PaymentSettingsController::class, 'update'])->name('billing.payment-settings.update');
Route::post('orders/{order}/payment-link', [PaymentSettingsController::class, 'orderLink'])->name('billing.orders.payment-link');
