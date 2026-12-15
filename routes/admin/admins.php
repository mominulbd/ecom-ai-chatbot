<?php

declare(strict_types=1);

use App\Http\Controllers\Web\Workspace\Admin\AdminUserController;
use Illuminate\Support\Facades\Route;

/*
| Admin users & roles (§6.3 #23). Auto-loaded inside prefix /admin, names "admin.", middleware
| [auth, verified, platform.admin, admin.secure, admin.permission] (module `admins`).
| The invite accept page lives outside /admin: routes/admin-invite.php.
*/

Route::get('admins', [AdminUserController::class, 'index'])->name('admins.index');
Route::get('admins/roles', [AdminUserController::class, 'roles'])->name('admins.roles');

Route::post('admins/invites', [AdminUserController::class, 'invite'])->name('admins.invites.store');
Route::post('admins/invites/{invitation}/resend', [AdminUserController::class, 'resendInvite'])->name('admins.invites.resend');
Route::delete('admins/invites/{invitation}', [AdminUserController::class, 'cancelInvite'])->name('admins.invites.destroy');

Route::patch('admins/{admin}/role', [AdminUserController::class, 'updateRole'])->name('admins.role');
Route::post('admins/{admin}/deactivate', [AdminUserController::class, 'deactivate'])->name('admins.deactivate');
Route::post('admins/{admin}/reactivate', [AdminUserController::class, 'reactivate'])->name('admins.reactivate');
Route::delete('admins/{admin}/sessions', [AdminUserController::class, 'revokeSessions'])->name('admins.sessions.destroy');
