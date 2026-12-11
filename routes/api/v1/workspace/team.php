<?php

declare(strict_types=1);

use App\Http\Controllers\Api\V1\Workspace\InvitationController;
use App\Http\Controllers\Api\V1\Workspace\TeamController;
use App\Models\Membership;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Support\Facades\Route;

Route::bind('teamMember', fn (string $value): Membership => Membership::query()
    ->where('workspace_id', CurrentWorkspace::id())
    ->with('user')
    ->findOrFail($value));

Route::name('workspace.team.')->group(function (): void {
    Route::get('team/members', [TeamController::class, 'index'])->name('members.index');
    Route::patch('team/members/{teamMember}', [TeamController::class, 'update'])->whereUuid('teamMember')->name('members.update');
    Route::delete('team/members/{teamMember}', [TeamController::class, 'destroy'])->whereUuid('teamMember')->name('members.destroy');
    Route::post('team/leave', [TeamController::class, 'leave'])->name('leave');
    Route::post('team/transfer-ownership', [TeamController::class, 'transfer'])->name('transfer');

    Route::get('team/invitations', [InvitationController::class, 'index'])->name('invitations.index');
    Route::post('team/invitations', [InvitationController::class, 'store'])->middleware('throttle:20,1')->name('invitations.store');
    Route::post('team/invitations/{invitation}/resend', [InvitationController::class, 'resend'])->whereUuid('invitation')->name('invitations.resend');
    Route::delete('team/invitations/{invitation}', [InvitationController::class, 'destroy'])->whereUuid('invitation')->name('invitations.destroy');
});
