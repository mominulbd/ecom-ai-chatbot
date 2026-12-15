<?php

declare(strict_types=1);

/*
| WhatsApp onboarding slot gate (tenant side). Owned by the WhatsApp slots agent.
| Auto-loaded inside middleware [auth, verified, workspace]. JSON endpoints for the WhatsApp connect dialog.
*/

use App\Http\Controllers\Web\Channels\WhatsappWaitlistController;
use Illuminate\Support\Facades\Route;

Route::get('channels/whatsapp/slot', [WhatsappWaitlistController::class, 'show'])->name('channels.whatsapp.slot');
Route::post('channels/whatsapp/waitlist', [WhatsappWaitlistController::class, 'store'])->name('channels.whatsapp.waitlist.join');
Route::post('channels/whatsapp/waitlist/leave', [WhatsappWaitlistController::class, 'destroy'])->name('channels.whatsapp.waitlist.leave');
