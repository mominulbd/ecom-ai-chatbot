<?php

declare(strict_types=1);

/*
| Commerce API routes. Owned by the commerce feature agent.
| Auto-loaded by routes/api.php: prefix /api/v1, names "api.v1.", middleware [auth:sanctum, workspace].
| Name routes "commerce.*" (full name api.v1.commerce.*) and use controllers in App\Http\Controllers\Api\V1\Commerce.
*/

use App\Http\Controllers\Api\V1\Commerce\CategoryController;
use App\Http\Controllers\Api\V1\Commerce\DeliveryZoneController;
use App\Http\Controllers\Api\V1\Commerce\InventoryController;
use App\Http\Controllers\Api\V1\Commerce\OrderController;
use App\Http\Controllers\Api\V1\Commerce\ProductController;
use App\Http\Controllers\Api\V1\Commerce\ProductImportController;
use Illuminate\Support\Facades\Route;

Route::name('commerce.')->group(function (): void {
    // Catalog
    Route::get('products/search', [ProductController::class, 'search'])->name('products.search');
    Route::get('products/import/template', [ProductImportController::class, 'template'])->name('products.import.template');
    Route::post('products/import/preview', [ProductImportController::class, 'preview'])->name('products.import.preview');
    Route::post('products/import', [ProductImportController::class, 'store'])->name('products.import.store');
    Route::get('products/import/{import}', [ProductImportController::class, 'show'])->name('products.import.show');
    Route::post('products/{product}/duplicate', [ProductController::class, 'duplicate'])->name('products.duplicate');
    Route::post('products/{product}/images', [ProductController::class, 'uploadImage'])->name('products.images.store');
    Route::delete('products/{product}/images/{image}', [ProductController::class, 'destroyImage'])->name('products.images.destroy');
    Route::get('variants/{variant}/availability', [ProductController::class, 'availability'])->name('variants.availability');
    Route::apiResource('products', ProductController::class);
    Route::apiResource('product-categories', CategoryController::class)->except('show')->parameters(['product-categories' => 'category']);

    // Inventory
    Route::get('inventory', [InventoryController::class, 'index'])->name('inventory.index');
    Route::get('inventory/summary', [InventoryController::class, 'summary'])->name('inventory.summary');
    Route::get('inventory/movements', [InventoryController::class, 'movements'])->name('inventory.movements');
    Route::post('inventory/adjust', [InventoryController::class, 'adjust'])->name('inventory.adjust');
    Route::get('commerce/settings', [InventoryController::class, 'settings'])->name('settings.show');
    Route::patch('commerce/settings', [InventoryController::class, 'updateSettings'])->name('settings.update');

    // Orders
    Route::get('orders/stats', [OrderController::class, 'stats'])->name('orders.stats');
    Route::post('orders/quote', [OrderController::class, 'quote'])->name('orders.quote');
    Route::post('orders/bulk-status', [OrderController::class, 'bulkStatus'])->name('orders.bulk-status');
    Route::post('orders/{order}/status', [OrderController::class, 'status'])->name('orders.status');
    Route::get('orders/{order}/invoice', [OrderController::class, 'invoice'])->name('orders.invoice');
    Route::apiResource('orders', OrderController::class)->except('destroy');

    // Delivery zones
    Route::get('delivery-zones/geo', [DeliveryZoneController::class, 'geo'])->name('delivery-zones.geo');
    Route::post('delivery-zones/reorder', [DeliveryZoneController::class, 'reorder'])->name('delivery-zones.reorder');
    Route::post('delivery-zones/test', [DeliveryZoneController::class, 'test'])->name('delivery-zones.test');
    Route::apiResource('delivery-zones', DeliveryZoneController::class)->parameters(['delivery-zones' => 'zone']);
});

// Printable invoice HTML behind a temporary signed URL (opened by the mobile app's browser / print view, no token).
Route::get('invoices/{workspace}/{order}', [OrderController::class, 'html'])
    ->name('commerce.invoice.html')
    ->middleware('signed')
    ->withoutMiddleware(['auth:sanctum', 'workspace']);
