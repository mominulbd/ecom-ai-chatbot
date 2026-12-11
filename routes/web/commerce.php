<?php

declare(strict_types=1);

/*
| Commerce web routes. Owned by the commerce feature agent.
| Auto-loaded by routes/web.php inside middleware [auth, verified, workspace].
| Name routes "commerce.*" and use controllers in App\Http\Controllers\Web\Commerce.
*/

use App\Http\Controllers\Web\Commerce\CategoryController;
use App\Http\Controllers\Web\Commerce\DeliveryZoneController;
use App\Http\Controllers\Web\Commerce\InventoryController;
use App\Http\Controllers\Web\Commerce\OrderController;
use App\Http\Controllers\Web\Commerce\ProductController;
use App\Http\Controllers\Web\Commerce\ProductImportController;
use Illuminate\Support\Facades\Route;

Route::name('commerce.')->group(function (): void {
    // Catalog
    Route::get('products/import', [ProductImportController::class, 'create'])->name('products.import');
    Route::get('products/import/template', [ProductImportController::class, 'template'])->name('products.import.template');
    Route::post('products/import/preview', [ProductImportController::class, 'preview'])->name('products.import.preview');
    Route::post('products/import', [ProductImportController::class, 'store'])->name('products.import.store');
    Route::get('products/import/{import}', [ProductImportController::class, 'show'])->name('products.import.show');
    Route::post('products/images', [ProductController::class, 'uploadImage'])->name('products.images.store');
    Route::post('products/bulk', [ProductController::class, 'bulk'])->name('products.bulk');
    Route::get('products/categories', [CategoryController::class, 'index'])->name('categories.index');
    Route::post('products/categories', [CategoryController::class, 'store'])->name('categories.store');
    Route::patch('products/categories/{category}', [CategoryController::class, 'update'])->name('categories.update');
    Route::delete('products/categories/{category}', [CategoryController::class, 'destroy'])->name('categories.destroy');
    Route::post('products/{product}/duplicate', [ProductController::class, 'duplicate'])->name('products.duplicate');
    Route::resource('products', ProductController::class);

    // Inventory
    Route::get('inventory', [InventoryController::class, 'index'])->name('inventory.index');
    Route::post('inventory/adjust', [InventoryController::class, 'adjust'])->name('inventory.adjust');
    Route::patch('inventory/settings', [InventoryController::class, 'settings'])->name('inventory.settings');

    // Orders
    Route::get('orders/delivery-zones', [DeliveryZoneController::class, 'index'])->name('delivery-zones.index');
    Route::post('orders/delivery-zones', [DeliveryZoneController::class, 'store'])->name('delivery-zones.store');
    Route::post('orders/delivery-zones/reorder', [DeliveryZoneController::class, 'reorder'])->name('delivery-zones.reorder');
    Route::post('orders/delivery-zones/test', [DeliveryZoneController::class, 'test'])->name('delivery-zones.test');
    Route::patch('orders/delivery-zones/{zone}', [DeliveryZoneController::class, 'update'])->name('delivery-zones.update');
    Route::delete('orders/delivery-zones/{zone}', [DeliveryZoneController::class, 'destroy'])->name('delivery-zones.destroy');
    Route::post('orders/quote', [OrderController::class, 'quote'])->name('orders.quote');
    Route::post('orders/bulk-status', [OrderController::class, 'bulkStatus'])->name('orders.bulk-status');
    Route::get('orders/search/variants', [OrderController::class, 'searchVariants'])->name('orders.search.variants');
    Route::get('orders/search/customers', [OrderController::class, 'searchCustomers'])->name('orders.search.customers');
    Route::post('orders/{order}/status', [OrderController::class, 'status'])->name('orders.status');
    Route::get('orders/{order}/invoice', [OrderController::class, 'invoice'])->name('orders.invoice');
    Route::resource('orders', OrderController::class)->except(['destroy']);
});
