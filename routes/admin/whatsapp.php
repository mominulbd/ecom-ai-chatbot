<?php

declare(strict_types=1);

use App\Http\Controllers\Web\Workspace\Admin\WhatsappSlotController;
use Illuminate\Support\Facades\Route;

/*
| Admin console · WhatsApp onboarding slots (§6.3 #11). Owned by the WhatsApp slots agent.
| Auto-loaded inside prefix /admin, names "admin.", middleware [auth, verified, platform.admin, admin.secure, admin.permission].
| Module "whatsapp": GET = view, everything else = edit.
*/

Route::get('whatsapp', [WhatsappSlotController::class, 'index'])->name('whatsapp.index');
Route::post('whatsapp/reserve', [WhatsappSlotController::class, 'reserve'])->name('whatsapp.reserve');
Route::post('whatsapp/notify', [WhatsappSlotController::class, 'notify'])->name('whatsapp.notify');
Route::post('whatsapp/entries/{entry}/reserve', [WhatsappSlotController::class, 'reserveEntry'])->name('whatsapp.entries.reserve');
Route::post('whatsapp/entries/{entry}/release', [WhatsappSlotController::class, 'release'])->name('whatsapp.entries.release');
Route::post('whatsapp/entries/{entry}/move', [WhatsappSlotController::class, 'move'])->name('whatsapp.entries.move');
Route::post('whatsapp/entries/{entry}/priority', [WhatsappSlotController::class, 'priority'])->name('whatsapp.entries.priority');
Route::post('whatsapp/entries/{entry}/cancel', [WhatsappSlotController::class, 'cancel'])->name('whatsapp.entries.cancel');
