<?php

declare(strict_types=1);

/*
| Channels web routes. Owned by the channels feature agent.
| Auto-loaded by routes/web.php inside middleware [auth, verified, workspace].
| Name routes "channels.*" and use controllers in App\Http\Controllers\Web\Channels.
*/

use App\Http\Controllers\Web\Channels\ChannelController;
use App\Http\Controllers\Web\Channels\ConnectController;
use App\Http\Controllers\Web\Channels\MetaWebhookController;
use App\Http\Controllers\Web\Channels\WhatsappTemplateController;
use Illuminate\Support\Facades\Route;

Route::name('channels.')->group(function (): void {
    Route::get('channels', [ChannelController::class, 'index'])->name('index');

    // Connect flows (literal segments before {channel}).
    Route::get('channels/facebook/connect', [ConnectController::class, 'facebookStart'])->name('facebook.connect');
    Route::get('channels/facebook/callback', [ConnectController::class, 'facebookCallback'])->name('facebook.callback');
    Route::post('channels/facebook/pages', [ConnectController::class, 'facebookConnect'])->name('facebook.pages');
    Route::get('channels/instagram/connect', [ConnectController::class, 'instagramStart'])->name('instagram.connect');
    Route::get('channels/instagram/callback', [ConnectController::class, 'instagramCallback'])->name('instagram.callback');
    Route::post('channels/whatsapp/embedded-signup', [ConnectController::class, 'whatsappSignup'])->name('whatsapp.signup');

    // WhatsApp templates.
    Route::get('channels/whatsapp/templates', [WhatsappTemplateController::class, 'index'])->name('templates.index');
    Route::get('channels/whatsapp/templates/create', [WhatsappTemplateController::class, 'create'])->name('templates.create');
    Route::post('channels/whatsapp/templates', [WhatsappTemplateController::class, 'store'])->name('templates.store');
    Route::post('channels/whatsapp/templates/sync', [WhatsappTemplateController::class, 'sync'])->name('templates.sync');
    Route::delete('channels/whatsapp/templates/{template}', [WhatsappTemplateController::class, 'destroy'])->name('templates.destroy');
    Route::post('channels/conversations/{conversation}/template', [WhatsappTemplateController::class, 'send'])->name('templates.send');

    Route::patch('channels/{channel}', [ChannelController::class, 'update'])->name('update');
    Route::post('channels/{channel}/health', [ChannelController::class, 'health'])->name('health');
    Route::delete('channels/{channel}', [ChannelController::class, 'destroy'])->name('destroy');
});

// Public Meta endpoints: outside session / auth / workspace / CSRF (the 'web' group is excluded entirely).
Route::withoutMiddleware(['web', 'auth', 'verified', 'workspace'])->group(function (): void {
    Route::get('webhooks/meta', [MetaWebhookController::class, 'verify'])->name('webhooks.meta.verify');
    Route::post('webhooks/meta', [MetaWebhookController::class, 'receive'])->name('webhooks.meta');
    Route::get('webhooks/meta/{product}', [MetaWebhookController::class, 'verify'])->whereIn('product', ['page', 'instagram', 'whatsapp'])->name('webhooks.meta.product.verify');
    Route::post('webhooks/meta/{product}', [MetaWebhookController::class, 'receive'])->whereIn('product', ['page', 'instagram', 'whatsapp'])->name('webhooks.meta.product');
    Route::post('meta/data-deletion', [MetaWebhookController::class, 'dataDeletion'])->name('meta.data-deletion');
    Route::post('meta/deauthorize', [MetaWebhookController::class, 'deauthorize'])->name('meta.deauthorize');
});

// Public deletion status page (guests): session + Inertia, no auth / workspace.
Route::withoutMiddleware(['auth', 'verified', 'workspace'])
    ->get('data-deletion/status', [MetaWebhookController::class, 'status'])->name('data-deletion.status');
