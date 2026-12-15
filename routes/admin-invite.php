<?php

declare(strict_types=1);

use App\Http\Controllers\Web\Workspace\AdminInviteController;
use Illuminate\Support\Facades\Route;

/*
| Admin console invite accept flow (Admin users & roles). Outside /admin: the invitee is not an admin yet.
| Must be required from routes/web.php (integration request) — guests and signed-in users.
*/

Route::get('admin-invite/{token}', [AdminInviteController::class, 'show'])
    ->where('token', '[A-Za-z0-9]{20,100}')
    ->name('admin-invite.show');

Route::post('admin-invite/{token}', [AdminInviteController::class, 'accept'])
    ->where('token', '[A-Za-z0-9]{20,100}')
    ->middleware('throttle:10,1')
    ->name('admin-invite.accept');
