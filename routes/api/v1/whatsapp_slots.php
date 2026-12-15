<?php

declare(strict_types=1);

/*
| WhatsApp onboarding slot gate (mobile API). Owned by the WhatsApp slots agent.
| Auto-loaded: prefix /api/v1, names "api.v1.", middleware [auth:sanctum, workspace].
*/

use App\Http\Controllers\Api\V1\Channels\WhatsappWaitlistController;
use Illuminate\Support\Facades\Route;

Route::get('channels/whatsapp/slot', [WhatsappWaitlistController::class, 'show'])->name('channels.whatsapp.slot');
Route::post('channels/whatsapp/waitlist', [WhatsappWaitlistController::class, 'store'])->name('channels.whatsapp.waitlist.join');
Route::post('channels/whatsapp/waitlist/leave', [WhatsappWaitlistController::class, 'destroy'])->name('channels.whatsapp.waitlist.leave');
