<?php

declare(strict_types=1);

use App\Http\Controllers\Web\Billing\BillingController;
use App\Http\Controllers\Web\Billing\PaymentCallbackController;
use App\Http\Controllers\Web\Billing\PaymentSettingsController;
use Illuminate\Foundation\Http\Middleware\PreventRequestForgery;
use Illuminate\Support\Facades\Route;

/*
| Billing web routes. Owned by the billing feature agent.
| Auto-loaded by routes/web.php inside middleware [auth, verified, workspace].
| Gateway callbacks and customer payment links are public (no auth/workspace/CSRF), see the last group.
*/

Route::prefix('billing')->name('billing.')->controller(BillingController::class)->group(function (): void {
    Route::get('/', 'overview')->name('index');
    Route::get('plans', 'plans')->name('plans');
    Route::get('top-up', 'checkout')->name('top-up');
    Route::get('checkout', 'checkout')->name('checkout');
    Route::post('checkout', 'startCheckout')->name('checkout.store');
    Route::get('payments/{payment}', 'payment')->name('payments.show');
    Route::get('ledger', 'ledger')->name('ledger');
    Route::get('ledger/export', 'exportLedger')->name('ledger.export');
    Route::get('invoices', 'invoices')->name('invoices.index');
    Route::get('invoices/{invoice}', 'invoice')->name('invoices.show');
    Route::patch('details', 'updateDetails')->name('details.update');
    Route::get('whatsapp-fees', 'whatsappFees')->name('whatsapp-fees');
});

Route::get('settings/payment-methods', [PaymentSettingsController::class, 'edit'])->name('billing.payment-methods.edit');
Route::patch('settings/payment-methods', [PaymentSettingsController::class, 'update'])->name('billing.payment-methods.update');
Route::post('orders/{order}/payment-link', [PaymentSettingsController::class, 'orderLink'])->name('billing.orders.payment-link');

// Public: payment gateways call these (server to server or cross-site POST), and customers open /pay links.
Route::withoutMiddleware(['auth', 'verified', 'workspace', PreventRequestForgery::class])
    ->controller(PaymentCallbackController::class)
    ->group(function (): void {
        Route::get('billing/callbacks/bkash/{payment}', 'bkash')->name('billing.callbacks.bkash');
        Route::post('billing/callbacks/sslcommerz/ipn', 'ipn')->name('billing.callbacks.sslcommerz.ipn');
        Route::match(['get', 'post'], 'billing/callbacks/sslcommerz/{result}', 'sslcommerz')
            ->whereIn('result', ['success', 'fail', 'cancel'])
            ->name('billing.callbacks.sslcommerz');
        Route::get('pay/{tranId}', 'pay')->name('billing.pay.show');
        Route::get('pay/{tranId}/done', 'done')->name('billing.pay.done');
    });
