<?php

declare(strict_types=1);

use App\Http\Controllers\Web\Workspace\Admin\ChannelHealthController;
use Illuminate\Support\Facades\Route;

/*
| Admin console · channel health actions (spec §6.3 #3 "force channel resubscribe" and #10).
| Auto-loaded inside prefix /admin, names "admin.", middleware [auth, verified, platform.admin, admin.secure, admin.permission].
| Module "channels": GET = view, POST = edit.
*/

Route::post('channels/bulk', [ChannelHealthController::class, 'bulk'])->name('channels.bulk');
Route::post('channels/{channel}/recheck', [ChannelHealthController::class, 'recheck'])->name('channels.recheck');
Route::post('channels/{channel}/resubscribe', [ChannelHealthController::class, 'resubscribe'])->name('channels.resubscribe');
Route::post('channels/{channel}/notify', [ChannelHealthController::class, 'notify'])->name('channels.notify');
