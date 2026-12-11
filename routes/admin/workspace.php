<?php

declare(strict_types=1);

use App\Http\Controllers\Web\Workspace\Admin\AiCostController;
use App\Http\Controllers\Web\Workspace\Admin\AuditLogController;
use App\Http\Controllers\Web\Workspace\Admin\ChannelHealthController;
use App\Http\Controllers\Web\Workspace\Admin\ComingSoonController;
use App\Http\Controllers\Web\Workspace\Admin\DeliveryFailureController;
use App\Http\Controllers\Web\Workspace\Admin\FeatureFlagController;
use App\Http\Controllers\Web\Workspace\Admin\ImpersonationController;
use App\Http\Controllers\Web\Workspace\Admin\OverviewController;
use App\Http\Controllers\Web\Workspace\Admin\TenantController;
use App\Http\Controllers\Web\Workspace\Admin\WebhookController;
use Illuminate\Support\Facades\Route;

/*
| Admin console routes. Owned by the workspace feature agent.
| Auto-loaded by routes/web.php: prefix /admin, names "admin.", middleware [auth, verified, platform.admin].
| The tenant scope is bypassed (CurrentWorkspace::bypassForRequest()) for every admin request. Web only (no mobile API).
| Plan / subscription / payments / credits pages belong to the billing module.
*/

Route::get('/', OverviewController::class)->name('overview');

Route::get('tenants', [TenantController::class, 'index'])->name('tenants.index');
Route::get('tenants/{workspace}', [TenantController::class, 'show'])->name('tenants.show');
Route::post('tenants/{workspace}/suspend', [TenantController::class, 'suspend'])->name('tenants.suspend');
Route::post('tenants/{workspace}/unsuspend', [TenantController::class, 'unsuspend'])->name('tenants.unsuspend');
Route::post('tenants/{workspace}/impersonate', [ImpersonationController::class, 'store'])->name('impersonation.start');

Route::get('impersonation', [ImpersonationController::class, 'index'])->name('impersonation.index');
Route::post('impersonation/stop', [ImpersonationController::class, 'stop'])->name('impersonation.stop');
Route::post('impersonation/{session}/end', [ImpersonationController::class, 'end'])->name('impersonation.end');

Route::get('channels', [ChannelHealthController::class, 'index'])->name('channels.index');

Route::get('webhooks', [WebhookController::class, 'index'])->name('webhooks.index');
Route::post('webhooks/batch', [WebhookController::class, 'batch'])->name('webhooks.batch');

Route::get('delivery-failures', [DeliveryFailureController::class, 'index'])->name('delivery.index');
Route::post('delivery-failures/retry', [DeliveryFailureController::class, 'retry'])->name('delivery.retry');

Route::get('ai-cost', [AiCostController::class, 'index'])->name('ai-cost.index');

Route::get('flags', [FeatureFlagController::class, 'index'])->name('flags.index');
Route::post('flags', [FeatureFlagController::class, 'store'])->name('flags.store');
Route::patch('flags/{flag}', [FeatureFlagController::class, 'update'])->name('flags.update');
Route::put('flags/{flag}/override', [FeatureFlagController::class, 'override'])->name('flags.override');

Route::get('audit', [AuditLogController::class, 'index'])->name('audit.index');

// Figma modules outside the L1 build: non-functional "coming soon" pages (billing pages excluded on purpose).
Route::get('{module}', ComingSoonController::class)
    ->whereIn('module', array_keys(ComingSoonController::MODULES))
    ->name('coming-soon');
