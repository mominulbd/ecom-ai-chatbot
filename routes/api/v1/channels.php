<?php

declare(strict_types=1);

/*
| Channels API routes. Owned by the channels feature agent.
| Auto-loaded by routes/api.php: prefix /api/v1, names "api.v1.", middleware [auth:sanctum, workspace].
| Name routes "channels.*" (full name api.v1.channels.*) and use controllers in App\Http\Controllers\Api\V1\Channels.
*/

use App\Http\Controllers\Api\V1\Channels\ChannelController;
use App\Http\Controllers\Api\V1\Channels\WhatsappTemplateController;
use Illuminate\Support\Facades\Route;

Route::name('channels.')->group(function (): void {
    Route::get('channels', [ChannelController::class, 'index'])->name('index');
    Route::get('channels/config', [ChannelController::class, 'config'])->name('config');
    Route::post('channels/whatsapp/embedded-signup', [ChannelController::class, 'whatsappSignup'])->name('whatsapp.signup');

    Route::get('channels/whatsapp/templates', [WhatsappTemplateController::class, 'index'])->name('templates.index');
    Route::post('channels/whatsapp/templates', [WhatsappTemplateController::class, 'store'])->name('templates.store');
    Route::post('channels/whatsapp/templates/sync', [WhatsappTemplateController::class, 'sync'])->name('templates.sync');
    Route::get('channels/whatsapp/templates/{template}', [WhatsappTemplateController::class, 'show'])->name('templates.show');
    Route::delete('channels/whatsapp/templates/{template}', [WhatsappTemplateController::class, 'destroy'])->name('templates.destroy');
    Route::post('conversations/{conversation}/whatsapp-template', [WhatsappTemplateController::class, 'send'])->name('templates.send');

    Route::get('channels/{channel}', [ChannelController::class, 'show'])->name('show');
    Route::patch('channels/{channel}', [ChannelController::class, 'update'])->name('update');
    Route::post('channels/{channel}/health', [ChannelController::class, 'health'])->name('health');
    Route::delete('channels/{channel}', [ChannelController::class, 'destroy'])->name('destroy');
});
